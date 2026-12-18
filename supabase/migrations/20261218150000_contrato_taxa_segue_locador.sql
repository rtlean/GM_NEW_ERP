-- US-4.10 Taxa por imóvel: na taxa do contrato, vazio (null) passa a significar "segue a taxa do locador".
-- Só dados, sem mudança de estrutura. Os contratos com a mesma taxa do locador ficam vazios, para acompanhar
-- quando a taxa do locador mudar. Nenhum valor de relatório muda: vazio calcula com a mesma taxa de hoje.
-- Conferido em 18/12/2026 (só leitura): 96 contratos, todos com taxa igual à do locador.
-- Rodar só com aprovação do dono do projeto.
update public.contracts c
set admin_fee_percent_basis_points = null
from public.properties p, public.owners o
where c.company_id = 1
  and p.id = c.property_id
  and o.id = p.owner_id
  and c.admin_fee_percent_basis_points = o.admin_fee_percent_basis_points;
