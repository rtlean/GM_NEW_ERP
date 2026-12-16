# Publicação

## Como está hoje: Netlify
- Projeto **`gmimobiliariaerp`** na Netlify, ligado ao repositório `rtlean/GM_NEW_ERP`. Endereço: https://gmimobiliariaerp.netlify.app
- **Produção:** todo merge na `main` publica sozinho (a Netlify roda o build com o plugin do Next.js). Não há upload manual nem pacote para gerar.
- **Prévia:** cada PR ganha um endereço próprio (`deploy-preview-<número>--gmimobiliariaerp.netlify.app`), comentado no PR pelo robô da Netlify.
- **Atenção:** se as variáveis de ambiente não tiverem valores próprios para *Deploy Previews*, a prévia usa o **mesmo banco de produção**, e o que for gravado ou excluído nela vale de verdade.
- **Variáveis de ambiente** ficam no painel da Netlify (Project configuration → Environment variables): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SECRET_KEY`. A chave secreta nunca vai para o repositório.
- **Mudança de banco** (migração em `supabase/migrations/`) não é aplicada pela Netlify: aplique no Supabase **antes** do merge quando o código novo depender dela.
- **Conferir depois de publicar:** no painel da Netlify, o deploy da `main` com o commit do merge aparece como *Published*; `/api/health` responde `{"status":"ok"}`; `/login` abre e o login funciona.
- **Voltar uma versão:** no painel da Netlify, aba Deploys, escolha o deploy anterior e clique em *Publish deploy*. O banco não volta junto.

## Histórico (não usar)
As seções abaixo descrevem o plano antigo de publicar na Integrator (VPS e painel Node.js). Ficam só como registro.

### Plano original: VPS da Integrator

> Rascunho: confirmar sistema operacional, acesso root e painel do plano contratado. Os comandos assumem Ubuntu 22.04/24.04 com acesso SSH.

#### O que contratar
- VPS com **acesso root (SSH)**, Ubuntu LTS, mínimo **1 vCPU e 2 GB de RAM** (estimativa para 2 usuários; confirmar no plano).
- **Domínio** (ex.: `erp.<dominio>.com.br`) apontado para o IP do VPS (registro DNS tipo A).

#### Instalação (uma vez) — o Claude conduz passo a passo
1. Atualizar o servidor e ligar o firewall (portas 22, 80, 443).
2. Instalar Node.js 22 LTS, PM2 e Nginx.
3. Clonar `rtlean/GM_NEW_ERP` em `/opt/gm-erp`, criar o arquivo `.env` com as chaves do Supabase.
4. `npm ci && npm run build`; copiar `public/` e `.next/static/` para `.next/standalone/`.
5. `pm2 start .next/standalone/server.js --name gm-erp` com `PORT=3000`; `pm2 save` e `pm2 startup`.
6. Nginx como proxy reverso do domínio → `localhost:3000`.
7. HTTPS gratuito com Let's Encrypt (Certbot).

#### Atualizar (a cada versão)
`git pull && npm ci && npm run build && (copiar estáticos) && pm2 restart gm-erp` — vamos transformar isso num script `deploy.sh`.

#### Plano B
Se o VPS ficar trabalhoso: publicar na Vercel (gratuito para começar) e apontar o domínio da Integrator para lá.

### Painel Integrator Node.js (hospedagem compartilhada)
Usado em 20/11/2026, no lugar do VPS, porque a conta tem o painel Integrator Node.js (não tem acesso root).

1. Na sua máquina (ou no ambiente de build): `npm ci` e depois `npm run build:deploy`. Isso gera `.next/standalone` com `public` e `.next/static` copiados.
2. Compacte a pasta do projeto contendo `server.js` (raiz) e `.next/standalone/`, e envie pela aba **Deploy** do painel (upload de arquivo).
3. Na aba **Registrar**: Index = `server.js`; domínio `admgmimobiliaria.com.br`; Node.js 22 (ou o mais alto disponível); modo Produção.
4. Variáveis de ambiente (cadastrar **antes** do build, pois `NEXT_PUBLIC_*` entram no código gerado): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
5. Ativar HTTPS (AutoSSL) no cPanel depois que o DNS propagar (registro A para o IP compartilhado do servidor).
6. Testar: `/api/health` responde `{"status":"ok"}`; `/login` abre; login funciona.

Observação: como a chave `SUPABASE_SECRET_KEY` fica só no painel, nunca no repositório.
