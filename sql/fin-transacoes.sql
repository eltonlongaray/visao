-- ═══════════════════════════════════════════════════════════════
-- 📊 TRANSAÇÕES (Organização Financeira › Controle financeiro) — Élton, 09/12/2026
-- O que a pessoa registra NA MÃO, por modalidade: gasto, ganho ou transferência
-- (igual ao "Registrar transação" do Minhas Economias). O Mercado Pago entra sozinho e
-- NÃO fica aqui: o app lê da conta dela na hora.
--   conta     = gasto: pago com · ganho: recebido em · transferência: saiu de
--   destino   = transferência: entrou em ('cofre:<nome>', 'negocio:<id>', 'invest' ou nome da conta)
--   categoria = gasto: fixo/variavel/trabalho/conta_negocio · ganho: de qual renda
--   negocio   = id da fonte de renda (renda_fontes) quando é do negócio
-- Só cria tabela nova e copia as Entradas antigas (fin_entradas) como ganhos.
-- Pode rodar mais de uma vez (o mesmo id não duplica).
-- ═══════════════════════════════════════════════════════════════
create table if not exists fin_transacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('gasto', 'ganho', 'transf')),
  data date not null default current_date,
  valor numeric(12,2) not null check (valor > 0 and valor < 100000000),
  descricao text not null check (char_length(descricao) between 1 and 120),
  conta text check (conta is null or char_length(conta) <= 80),
  destino text check (destino is null or char_length(destino) <= 80),
  categoria text check (categoria is null or char_length(categoria) <= 80),
  negocio text check (negocio is null or char_length(negocio) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists fin_transacoes_user_data on fin_transacoes (user_id, data desc);
alter table fin_transacoes enable row level security;
drop policy if exists fin_transacoes_dona on fin_transacoes;
create policy fin_transacoes_dona on fin_transacoes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- As Entradas registradas na mão viram ganhos (a tela de Entradas saiu, Élton 09/12)
insert into fin_transacoes (id, user_id, tipo, data, valor, descricao, conta, categoria, created_at)
select id, user_id, 'ganho', data, valor, left(coalesce(nullif(trim(descricao), ''), fonte), 120),
       case origem when 'dinheiro' then 'Dinheiro' when 'mp' then 'Mercado Pago' else coalesce(banco, 'Outro banco') end,
       fonte, created_at
from fin_entradas
on conflict (id) do nothing;

notify pgrst, 'reload schema';
