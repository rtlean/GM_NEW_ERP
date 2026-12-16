-- Imóvel desocupado: novo status de cobrança. Aditiva (não altera nem remove valores existentes).
ALTER TYPE entry_status ADD VALUE IF NOT EXISTS 'vacant';
