-- Marca se o contrato entra no relatório mensal. Aditiva: padrão true, nada existente muda.
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS incluir_no_relatorio boolean NOT NULL DEFAULT true;
