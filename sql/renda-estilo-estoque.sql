-- ═══════════════════════════════════════════════════════════════
-- 🏷️ ESTILO DO NEGÓCIO + 📦 ESTOQUE DA LOJA — Élton, 11/12/2026
-- estilo  = o que o negócio é (Mentoria, Loja, Agência…): aparece embaixo do nome e define
--           o que tem por dentro (a Loja ganha o Estoque).
-- renda_produtos = estoque de um negócio: custo, preço de venda e quantidade de cada produto.
-- renda_vendas   = cada venda (produto, quantidade, valor, cliente); o app baixa o estoque.
-- Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table renda_fontes add column if not exists estilo text
  check (estilo is null or char_length(estilo) <= 20);

create table if not exists renda_produtos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fonte_id uuid not null references renda_fontes(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 80),
  custo numeric(12,2) check (custo is null or (custo >= 0 and custo < 100000000)),
  preco numeric(12,2) check (preco is null or (preco >= 0 and preco < 100000000)),
  qtd integer not null default 0 check (qtd between -100000 and 1000000),
  ordem double precision not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists renda_produtos_fonte_idx on renda_produtos (fonte_id, ordem);

grant select, insert, update, delete on renda_produtos to authenticated;
alter table renda_produtos enable row level security;
drop policy if exists renda_produtos_dona on renda_produtos;
create policy renda_produtos_dona on renda_produtos for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Teto: até 2000 produtos por pessoa
create or replace function renda_produtos_teto() returns trigger language plpgsql as $$
declare n int;
begin
  select count(*) into n from renda_produtos where owner_id = new.owner_id;
  if n >= 2000 then raise exception 'Limite de 2000 produtos'; end if;
  return new;
end $$;
drop trigger if exists renda_produtos_teto on renda_produtos;
create trigger renda_produtos_teto before insert on renda_produtos for each row execute function renda_produtos_teto();

-- 🧾 VENDAS da loja: cada venda baixa o estoque e vira um ganho no Controle financeiro
create table if not exists renda_vendas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fonte_id uuid not null references renda_fontes(id) on delete cascade,
  produto_id uuid references renda_produtos(id) on delete set null,
  produto text not null check (char_length(produto) between 1 and 80),
  qtd integer not null default 1 check (qtd between 1 and 100000),
  valor numeric(12,2) not null check (valor >= 0 and valor < 100000000),
  custo numeric(12,2) check (custo is null or (custo >= 0 and custo < 100000000)),
  cliente_id uuid references renda_clientes(id) on delete set null,
  transacao_id uuid,
  data date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists renda_vendas_fonte_idx on renda_vendas (fonte_id, data);
grant select, insert, update, delete on renda_vendas to authenticated;
alter table renda_vendas enable row level security;
drop policy if exists renda_vendas_dona on renda_vendas;
create policy renda_vendas_dona on renda_vendas for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create or replace function renda_vendas_teto() returns trigger language plpgsql as $$
declare n int;
begin
  select count(*) into n from renda_vendas where owner_id = new.owner_id;
  if n >= 20000 then raise exception 'Limite de 20000 vendas'; end if;
  return new;
end $$;
drop trigger if exists renda_vendas_teto on renda_vendas;
create trigger renda_vendas_teto before insert on renda_vendas for each row execute function renda_vendas_teto();

notify pgrst, 'reload schema';

-- Confere: deve aparecer true
select exists (select 1 from information_schema.columns where table_name = 'renda_fontes' and column_name = 'estilo')
   and exists (select 1 from information_schema.tables where table_name = 'renda_produtos')
   and exists (select 1 from information_schema.tables where table_name = 'renda_vendas') as "estilo_estoque_vendas";
