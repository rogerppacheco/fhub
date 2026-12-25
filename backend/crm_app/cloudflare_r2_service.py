"""
Upload de arquivos para Cloudflare R2 (API S3-compatível).

Estrutura de chaves: {R2_FOLDER_ROOT}/{pasta_funcional}/{subpastas}/{arquivo}
Ex.: CDOI_BN_Vertical/BN_Apoia/material.pdf
"""
from __future__ import annotations

import logging
import mimetypes
import re
import urllib.parse
import uuid
from io import BytesIO
from typing import Any, BinaryIO, Dict, Optional, Union

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from django.conf import settings

logger = logging.getLogger(__name__)

FileLike = Union[BinaryIO, BytesIO]


class CloudflareR2StorageError(Exception):
    """Erro ao interagir com o bucket R2."""


class CloudflareR2Storage:
    """Cliente de upload para Cloudflare R2 com URL pública estável."""

    def __init__(self) -> None:
        self.account_id = settings.CLOUDFLARE_R2_ACCOUNT_ID
        self.access_key_id = settings.CLOUDFLARE_R2_ACCESS_KEY_ID
        self.secret_access_key = settings.CLOUDFLARE_R2_SECRET_ACCESS_KEY
        self.bucket_name = settings.CLOUDFLARE_R2_BUCKET_NAME
        self.public_base_url = (settings.CLOUDFLARE_R2_PUBLIC_URL or "").rstrip("/")
        self.folder_root = settings.R2_FOLDER_ROOT.strip("/")

        if not all([self.account_id, self.access_key_id, self.secret_access_key, self.bucket_name]):
            raise CloudflareR2StorageError(
                "Credenciais R2 incompletas. Configure CLOUDFLARE_R2_ACCOUNT_ID, "
                "CLOUDFLARE_R2_ACCESS_KEY_ID, CLOUDFLARE_R2_SECRET_ACCESS_KEY e "
                "CLOUDFLARE_R2_BUCKET_NAME."
            )

        self._client = boto3.client(
            "s3",
            endpoint_url=f"https://{self.account_id}.r2.cloudflarestorage.com",
            aws_access_key_id=self.access_key_id,
            aws_secret_access_key=self.secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )

    def _build_object_key(self, folder_name: str, filename: str) -> str:
        """Monta a chave do objeto com prefixo raiz e pastas por função."""
        safe_folder = "/".join(
            part.strip("/")
            for part in (folder_name or "").split("/")
            if part and part.strip("/")
        )
        safe_filename = (filename or "arquivo").replace("\\", "/").split("/")[-1]
        parts = [self.folder_root]
        if safe_folder:
            parts.append(safe_folder)
        parts.append(safe_filename)
        return "/".join(parts)

    def _guess_content_type(self, filename: str) -> str:
        content_type, _ = mimetypes.guess_type(filename)
        return content_type or "application/octet-stream"

    def _build_public_url(self, object_key: str) -> str:
        if not self.public_base_url:
            raise CloudflareR2StorageError(
                "CLOUDFLARE_R2_PUBLIC_URL não configurada. "
                "Habilite a URL pública do bucket no painel Cloudflare."
            )
        encoded_key = urllib.parse.quote(object_key, safe="/")
        return f"{self.public_base_url}/{encoded_key}"

    def _read_content(self, file_obj: FileLike) -> bytes:
        if hasattr(file_obj, "seek"):
            file_obj.seek(0)
        content = file_obj.read()
        if isinstance(content, str):
            content = content.encode("utf-8")
        if not content:
            raise CloudflareR2StorageError("Arquivo vazio — upload cancelado.")
        return content

    def upload_file(self, file_obj: FileLike, folder_name: str, filename: str) -> str:
        """
        Envia arquivo ao R2 e retorna URL pública de acesso direto.
        """
        object_key = self._build_object_key(folder_name, filename)
        content = self._read_content(file_obj)
        content_type = self._guess_content_type(filename)

        logger.info("[R2] Upload: %s (%s bytes)", object_key, len(content))
        try:
            self._client.put_object(
                Bucket=self.bucket_name,
                Key=object_key,
                Body=content,
                ContentType=content_type,
            )
        except ClientError as exc:
            error = exc.response.get("Error", {})
            raise CloudflareR2StorageError(
                f"Erro no upload R2 ({error.get('Code', 'unknown')}): {error.get('Message', exc)}"
            ) from exc

        public_url = self._build_public_url(object_key)
        logger.info("[R2] Upload concluído: %s", public_url[:120])
        return public_url

    def upload_file_and_get_download_url(
        self, file_obj: FileLike, folder_name: str, filename: str
    ) -> str:
        """
        Compatível com o antigo OneDriveUploader: retorna URL direta para download/visualização.
        No R2, o comportamento é o mesmo de upload_file().
        """
        return self.upload_file(file_obj, folder_name, filename)

    def upload_private_key(
        self,
        file_obj: FileLike,
        object_key: str,
        *,
        content_type: Optional[str] = None,
    ) -> str:
        """
        Grava arquivo diretamente em uma chave opaca isolada (ex.: fhub/emp_<id>/...)
        sem expor URL pública r2.dev e sem alterar ACL do bucket compartilhado.
        """
        key = (object_key or "").strip().lstrip("/")
        if not key:
            raise CloudflareR2StorageError("object_key inválida para upload R2.")
        content = self._read_content(file_obj)
        ctype = content_type or self._guess_content_type(key)
        logger.info("[R2] Upload isolado: %s (%s bytes)", key, len(content))
        try:
            self._client.put_object(
                Bucket=self.bucket_name,
                Key=key,
                Body=content,
                ContentType=ctype,
            )
        except ClientError as exc:
            error = exc.response.get("Error", {})
            raise CloudflareR2StorageError(
                f"Erro no upload R2 ({error.get('Code', 'unknown')}): {error.get('Message', exc)}"
            ) from exc
        return key

    def generate_presigned_url(
        self,
        object_key: str,
        *,
        expires_in: int = 300,
        response_content_disposition: Optional[str] = None,
        response_content_type: Optional[str] = None,
    ) -> str:
        """Gera URL assinada S3v4 de curta duração para leitura privada de objeto no R2."""
        key = (object_key or "").strip().lstrip("/")
        if not key:
            raise CloudflareR2StorageError("object_key inválida para presigned URL.")
        params: Dict[str, Any] = {"Bucket": self.bucket_name, "Key": key}
        if response_content_disposition:
            params["ResponseContentDisposition"] = response_content_disposition
        if response_content_type:
            params["ResponseContentType"] = response_content_type
        ttl = max(30, min(int(expires_in), 3600))
        try:
            return self._client.generate_presigned_url(
                "get_object",
                Params=params,
                ExpiresIn=ttl,
            )
        except ClientError as exc:
            error = exc.response.get("Error", {})
            raise CloudflareR2StorageError(
                f"Erro ao assinar URL R2 ({error.get('Code', 'unknown')}): {error.get('Message', exc)}"
            ) from exc

    def get_object_stream(
        self,
        object_key: str,
        *,
        range_header: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Obtém stream de objeto do R2 com suporte opcional a Range requests."""
        key = (object_key or "").strip().lstrip("/")
        kwargs: Dict[str, Any] = {"Bucket": self.bucket_name, "Key": key}
        if range_header:
            kwargs["Range"] = range_header
        try:
            return self._client.get_object(**kwargs)
        except ClientError as exc:
            error = exc.response.get("Error", {})
            raise CloudflareR2StorageError(
                f"Erro ao ler objeto R2 ({error.get('Code', 'unknown')}): {error.get('Message', exc)}"
            ) from exc

    def copy_object_key(self, source_key: str, dest_key: str) -> None:
        """Copia um objeto dentro do mesmo bucket sem deletar o objeto de origem."""
        src = (source_key or "").strip().lstrip("/")
        dst = (dest_key or "").strip().lstrip("/")
        if not src or not dst:
            raise CloudflareR2StorageError("Chaves origem/destino inválidas para copy_object.")
        try:
            self._client.copy_object(
                Bucket=self.bucket_name,
                CopySource={"Bucket": self.bucket_name, "Key": src},
                Key=dst,
            )
        except ClientError as exc:
            error = exc.response.get("Error", {})
            raise CloudflareR2StorageError(
                f"Erro ao copiar objeto R2 ({error.get('Code', 'unknown')}): {error.get('Message', exc)}"
            ) from exc


def is_fhub_r2_key(value: Optional[str]) -> bool:
    """Retorna True se o valor é uma chave opaca isolada do prefixo fhub/emp_<id>/."""
    raw = (value or "").strip()
    return raw.startswith("fhub/emp_")


def build_fhub_auditoria_recording_key(
    empresa_id: int,
    venda_id: int,
    extension: str = ".mp3",
) -> str:
    """Chave opaca isolada por tenant para gravações de auditoria (zero CPF/nome)."""
    ext_clean = (extension or ".mp3").strip().lower()
    if not ext_clean.startswith("."):
        ext_clean = f".{ext_clean}"
    ext_clean = re.sub(r"[^.a-z0-9]", "", ext_clean) or ".mp3"
    return f"fhub/emp_{int(empresa_id)}/auditoria_ligacoes/venda_{int(venda_id)}/{uuid.uuid4().hex}{ext_clean}"


def build_fhub_fatura_pdf_key(empresa_id: int, fatura_id: int) -> str:
    """Chave opaca isolada por tenant para PDFs de fatura M-10 (zero CPF/nome)."""
    return f"fhub/emp_{int(empresa_id)}/faturas/fat_{int(fatura_id)}/{uuid.uuid4().hex}.pdf"


def sanitize_r2_folder_name(value: str, max_length: int = 80) -> str:
    """Normaliza nome de pasta para uso seguro no R2."""
    cleaned = re.sub(r"[^\w\s\-_.]", "", str(value or "")).strip()
    cleaned = re.sub(r"\s+", "_", cleaned)
    return (cleaned or "pasta")[:max_length]

