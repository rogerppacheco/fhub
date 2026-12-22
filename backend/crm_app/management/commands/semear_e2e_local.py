"""
Semeia massa mínima isolada para a suíte E2E local (Playwright).

Trava de segurança: recusa execução se o banco padrão não for SQLite local.
"""
import json
from datetime import date, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from crm_app.models import (
    BoasVindasEnviado,
    Cliente,
    ContratoM10,
    DocumentoConhecimentoIA,
    FhubApoia,
    FormaPagamento,
    LogImportacaoOSAB,
    MotivoPendencia,
    Operadora,
    Plano,
    SafraM10,
    StatusCRM,
    Venda,
    WhatsAppChannel,
    WhatsAppConversation,
)
from crm_app.services.catalogos_padrao import semear_catalogos_da_matriz
from tenants.testing import ativar_empresa_matriz
from tenants.utils import tenant_context
from usuarios.models import Perfil, PermissaoPerfil, Usuario


class Command(BaseCommand):
    help = 'Semeia massa isolada de testes E2E em SQLite local (recusa bancos não-SQLite).'

    def handle(self, *args, **options):
        engine = settings.DATABASES['default'].get('ENGINE', '')
        db_name = str(settings.DATABASES['default'].get('NAME', ''))
        if 'sqlite3' not in engine:
            raise CommandError(
                f'Recusado: semear_e2e_local só pode rodar em SQLite local (atual: {engine}).'
            )
        if 'e2e' not in db_name.lower() and 'test' not in db_name.lower():
            raise CommandError(
                f'Recusado: use --settings=gestao_equipes.settings_e2e (banco atual: {db_name}).'
            )

        matriz = ativar_empresa_matriz()
        semear_catalogos_da_matriz(aplicar=True)

        with tenant_context(matriz):
            perfil_dir = Perfil.objects.filter(nome='Diretoria').first()
            if not perfil_dir:
                perfil_dir, _ = Perfil.objects.get_or_create(
                    cod_perfil='DIRETORIA',
                    defaults={'nome': 'Diretoria'},
                )
            perfil_vend = Perfil.objects.filter(nome='Vendedor').first()
            if not perfil_vend:
                perfil_vend, _ = Perfil.objects.get_or_create(
                    cod_perfil='VENDEDOR',
                    defaults={'nome': 'Vendedor'},
                )

            # Libera todos os recursos mapeados para Diretoria
            recursos_dir = [
                'vendas', 'auditoria', 'esteira', 'qualidade', 'comissao', 'funil',
                'usuarios', 'clientes', 'presenca', 'importacoes', 'vertical',
                'apoia', 'conhecimento_ia', 'informa', 'whatsapp', 'cadastros',
                'boas_vindas', 'bonus_m10', 'performance', 'governanca', 'controle_tts',
                'antecipar_instalacao', 'vendas_equipe', 'esteira_vendas_totais',
                'esteira_gestao', 'esteira_churn', 'esteira_tempo',
            ]
            for rec in recursos_dir:
                PermissaoPerfil.objects.update_or_create(
                    perfil=perfil_dir,
                    recurso=rec,
                    defaults={
                        'pode_ver': True,
                        'pode_criar': True,
                        'pode_editar': True,
                        'pode_excluir': True,
                    },
                )
            PermissaoPerfil.objects.update_or_create(
                perfil=perfil_vend,
                recurso='vendas',
                defaults={'pode_ver': True, 'pode_criar': True, 'pode_editar': True, 'pode_excluir': False},
            )

            user_dir, _ = Usuario.objects.update_or_create(
                username='e2e_diretoria',
                defaults={
                    'email': 'e2e_diretoria@fhub.local',
                    'first_name': 'Diretoria',
                    'last_name': 'E2E',
                    'perfil': perfil_dir,
                    'empresa': matriz,
                    'is_active': True,
                    'is_staff': True,
                    'is_superuser': True,
                },
            )
            user_dir.set_password('E2eFhub!2026')
            if hasattr(user_dir, 'precisa_trocar_senha'):
                user_dir.precisa_trocar_senha = False
            user_dir.save()

            user_vend, _ = Usuario.objects.update_or_create(
                username='e2e_vendedor',
                defaults={
                    'email': 'e2e_vendedor@fhub.local',
                    'first_name': 'Vendedor',
                    'last_name': 'E2E',
                    'perfil': perfil_vend,
                    'empresa': matriz,
                    'is_active': True,
                    'is_staff': False,
                    'is_superuser': False,
                },
            )
            user_vend.set_password('E2eFhub!2026')
            if hasattr(user_vend, 'precisa_trocar_senha'):
                user_vend.precisa_trocar_senha = False
            user_vend.save()

            operadora, _ = Operadora.objects.get_or_create(
                nome='NIO Fibra',
                defaults={'ativo': True},
            )
            plano_500, _ = Plano.objects.get_or_create(
                nome='Fibra 500 Mega',
                defaults={
                    'operadora': operadora,
                    'valor': Decimal('109.90'),
                    'ativo': True,
                },
            )
            Plano.objects.get_or_create(
                nome='Fibra 700 Mega',
                defaults={
                    'operadora': operadora,
                    'valor': Decimal('129.90'),
                    'ativo': True,
                },
            )
            forma_boleto, _ = FormaPagamento.objects.get_or_create(
                nome='Boleto',
                defaults={'ativo': True},
            )
            FormaPagamento.objects.get_or_create(
                nome='Cartão de Crédito',
                defaults={'ativo': True},
            )

            st_em_auditoria, _ = StatusCRM.objects.get_or_create(
                nome='Em Auditoria',
                tipo='Tratamento',
                defaults={'estado': 'Aberto'},
            )
            st_aprovada, _ = StatusCRM.objects.get_or_create(
                nome='Aprovada',
                tipo='Tratamento',
                defaults={'estado': 'Fechado'},
            )
            st_agendado, _ = StatusCRM.objects.get_or_create(
                nome='AGENDADO',
                tipo='Esteira',
                defaults={'estado': 'Aberto'},
            )
            st_pendente, _ = StatusCRM.objects.get_or_create(
                nome='PENDENTE',
                tipo='Esteira',
                defaults={'estado': 'Aberto'},
            )
            st_instalada, _ = StatusCRM.objects.get_or_create(
                nome='INSTALADA',
                tipo='Esteira',
                defaults={'estado': 'Fechado'},
            )
            StatusCRM.objects.get_or_create(
                nome='CANCELADA',
                tipo='Esteira',
                defaults={'estado': 'Fechado'},
            )
            motivo_pend, _ = MotivoPendencia.objects.get_or_create(
                nome='Sem contato com cliente',
                defaults={'tipo_pendencia': 'CLIENTE'},
            )

            hoje = timezone.localdate()

            cli1, _ = Cliente.objects.update_or_create(
                cpf_cnpj='52998224725',
                defaults={
                    'nome_razao_social': 'Maria Silva E2E',
                    'email': 'maria.e2e@fhub.local',
                },
            )
            cli2, _ = Cliente.objects.update_or_create(
                cpf_cnpj='11144477735',
                defaults={
                    'nome_razao_social': 'João Santos E2E',
                    'email': 'joao.e2e@fhub.local',
                },
            )
            cli3, _ = Cliente.objects.update_or_create(
                cpf_cnpj='98765432100',
                defaults={
                    'nome_razao_social': 'Ana Costa E2E',
                    'email': 'ana.e2e@fhub.local',
                },
            )
            cli4, _ = Cliente.objects.update_or_create(
                cpf_cnpj='39053344705',
                defaults={
                    'nome_razao_social': 'Carlos Oliveira E2E',
                    'email': 'carlos.e2e@fhub.local',
                },
            )

            base_end = {
                'cep': '80010-000',
                'logradouro': 'Rua XV de Novembro',
                'numero_residencia': '100',
                'bairro': 'Centro',
                'cidade': 'Curitiba',
                'estado': 'PR',
                'plano': plano_500,
                'forma_pagamento': forma_boleto,
                'vendedor': user_vend,
                'telefone1': '41999990001',
                'telefone2': '41999990002',
                'nome_mae': 'Helena Silva',
                'data_nascimento': date(1990, 5, 15),
            }

            venda_auditoria, _ = Venda.objects.update_or_create(
                cliente=cli1,
                ordem_servico='12345601',
                defaults={
                    **base_end,
                    'status_tratamento': st_em_auditoria,
                    'status_esteira': None,
                    'ativo': True,
                },
            )
            venda_agendada, _ = Venda.objects.update_or_create(
                cliente=cli2,
                ordem_servico='12345602',
                defaults={
                    **base_end,
                    'status_tratamento': st_aprovada,
                    'status_esteira': st_agendado,
                    'data_agendamento': hoje + timedelta(days=1),
                    'periodo_agendamento': 'MANHA',
                    'ativo': True,
                },
            )
            venda_pendente, _ = Venda.objects.update_or_create(
                cliente=cli3,
                ordem_servico='12345603',
                defaults={
                    **base_end,
                    'status_tratamento': st_aprovada,
                    'status_esteira': st_pendente,
                    'motivo_pendencia': motivo_pend,
                    'ativo': True,
                },
            )
            venda_instalada, _ = Venda.objects.update_or_create(
                cliente=cli4,
                ordem_servico='1-123456789012',
                defaults={
                    **base_end,
                    'status_tratamento': st_aprovada,
                    'status_esteira': st_instalada,
                    'data_instalacao': hoje,
                    'data_agendamento': hoje,
                    'ativo': True,
                },
            )

            BoasVindasEnviado.objects.get_or_create(
                venda=venda_instalada,
                defaults={
                    'telefone': '5541999990001',
                },
            )

            LogImportacaoOSAB.objects.get_or_create(
                nome_arquivo='osab_e2e_amostra.xlsx',
                defaults={
                    'usuario': user_dir,
                    'status': 'SUCESSO',
                    'total_registros': 10,
                    'total_processadas': 10,
                    'atualizados': 4,
                    'vendas_encontradas': 4,
                    'mensagem': 'Importação de amostra E2E concluída.',
                },
            )

            DocumentoConhecimentoIA.objects.get_or_create(
                titulo='Manual Comercial E2E',
                defaults={
                    'arquivo': 'conhecimento_ia/e2e/manual_e2e.pdf',
                    'nome_original': 'manual_e2e.pdf',
                    'tipo': 'PDF',
                    'conteudo_extraido': 'Conteúdo de amostra para validação E2E do Conhecimento IA.',
                    'ativo': True,
                    'usuario': user_dir,
                },
            )

            FhubApoia.objects.update_or_create(
                titulo='Guia de Operação E2E',
                defaults={
                    'arquivo': 'fhub_apoia/e2e/guia_e2e.pdf',
                    'url_externa': 'https://fhub.local/e2e/guia_e2e.pdf',
                    'nome_original': 'guia_e2e.pdf',
                    'tipo_arquivo': 'PDF',
                    'tamanho_bytes': 2048,
                    'descricao': 'Arquivo de amostra para validação E2E do Apoia.',
                    'categoria': 'Manuais',
                    'ativo': True,
                    'usuario_upload': user_dir,
                },
            )

            mes_ref = hoje.replace(day=1)
            safra, _ = SafraM10.objects.update_or_create(
                mes_referencia=mes_ref,
                defaults={
                    'total_instalados': 1,
                    'total_ativos': 1,
                    'total_elegivel_bonus': 1,
                    'valor_bonus_total': Decimal('150.00'),
                },
            )
            ContratoM10.objects.update_or_create(
                ordem_servico=venda_instalada.ordem_servico,
                defaults={
                    'numero_contrato': 'CTR-E2E-0001',
                    'safra': safra,
                    'venda': venda_instalada,
                    'cliente_nome': cli4.nome_razao_social,
                    'cpf_cliente': cli4.cpf_cnpj,
                    'vendedor': user_vend,
                    'plano_original': plano_500.nome,
                    'plano_atual': plano_500.nome,
                    'data_instalacao': hoje,
                    'status_contrato': 'ATIVO',
                    'elegivel_bonus': True,
                },
            )

            canal_cliente, _ = WhatsAppChannel.objects.get_or_create(
                role='cliente',
                defaults={
                    'nome': 'Canal Cliente E2E',
                    'provider': 'evolution',
                    'ativo': True,
                },
            )
            WhatsAppConversation.objects.get_or_create(
                channel=canal_cliente,
                telefone='5541999990001',
                defaults={
                    'contact_name': 'Maria Silva E2E',
                    'venda': venda_agendada,
                    'status': WhatsAppConversation.STATUS_ABERTA,
                },
            )

        resumo = {
            'slug': matriz.slug,
            'venda_auditoria_id': venda_auditoria.id,
            'venda_esteira_id': venda_agendada.id,
            'venda_instalada_id': venda_instalada.id,
            'cliente_id': cli1.id,
            'whatsapp_telefone': '5541999990001',
        }
        self.stdout.write(json.dumps(resumo))
