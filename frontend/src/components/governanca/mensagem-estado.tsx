type Props = {
  erro?: string;
  ok?: boolean;
  detalhe?: string;
};

export function MensagemEstado({ erro, ok, detalhe }: Props) {
  if (erro) return <p className="text-sm text-destructive">{erro}</p>;
  if (ok) return <p className="text-sm text-muted-foreground">{detalhe || "Salvo."}</p>;
  return null;
}
