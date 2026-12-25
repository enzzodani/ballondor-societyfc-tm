# Ballon d'Or 2026.2 — SocietyFC

Sistema oficial e de código aberto para a votação, apuração e cerimônia de premiação de fim de temporada do **SocietyFC**.

O código é público para garantir total transparência nas regras de pontuação, contagem de votos, bloqueio de autovoto e sigilo até a cerimônia presencial.

## Categorias & Regras

- **Ballon d'Or 2026.2:** Top 10 com pontuação oficial da France Football (`15, 12, 10, 8, 7, 5, 4, 3, 2, 1`).
- **Luva de Ouro:** Top 3 (`5, 3, 1`) — qualquer atleta da temporada pode ser votado.
- **Revelação:** Top 3 (`5, 3, 1`) — atletas elegíveis marcados no painel admin.
- **Melhor Atleta de Casa (INF/UFG):** Top 3 (`5, 3, 1`).
- **Melhor Atleta "Estrangeiro" (fora do INF/UFG):** Top 3 (`5, 3, 1`).
- **Chuteira de Ouro:** Artilheiro absoluto da temporada `2026.2` (estatística oficial do App-fut).
- **Garçom de Ouro:** Líder absoluto em assistências da temporada `2026.2` (estatística oficial do App-fut).

### Garantias de Integridade
- **Sem autovoto:** o nome do próprio eleitor é removido das opções na interface e rejeitado no servidor (`src/app/api/vote/submit/route.ts`).
- **Sem duplicatas:** um jogador não pode aparecer duas vezes no mesmo ranking.
- **Prazo real no servidor:** qualquer voto enviado após `voting_ends_at` é rejeitado pelo backend.
- **Edição até o encerramento:** cada eleitor entra com seu código pessoal e pode alterar seu voto até o countdown zerar.
- **Sigilo até a cerimônia:** resultados só ficam acessíveis via **PIN exclusivo da cerimônia** (`/admin/cerimonia`) e só aparecem publicamente na página inicial (`/`) após publicação oficial.
- **Integração somente leitura:** o banco do `App-fut` é consultado apenas para leitura de estatísticas; todos os votos ficam em um banco **libSQL/Turso** separado.

## Rodando Localmente

```bash
cp .env.example .env.local
npm install
npm run dev
```

Acesse `http://localhost:3000`.

## Deploy na Vercel

Configure as variáveis de ambiente (veja `.env.example`):

- `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` (banco libSQL grátis no Turso)
- `ADMIN_PASSWORD`, `CEREMONY_PIN` e `SESSION_SECRET`
- `APPFUT_SUPABASE_URL` e `APPFUT_SUPABASE_SECRET_KEY` *(opcional, para sincronizar stats ao vivo do App-fut em modo somente leitura)*
