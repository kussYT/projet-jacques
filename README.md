# projet-jacques
Démo sur dossiers fictifs de pré-étude de crédit. Le client renseigne son projet et dépose ses pièces. Le courtier vérifie les valeurs extraites, les corrige et valide la pré-étude.

## Démarrage local dans Ubuntu (WSL)

Utiliser Node.js 22 ou 24 et les binaires serveur PostgreSQL déjà installés dans Ubuntu.

```bash
npm ci
cp -n .env.example .env.local
bash scripts/start-db.sh
npm run dev
```

Ouvrir http://127.0.0.1:3000 depuis Windows. La route /api/health doit renvoyer {"database":"ok"}.
Les identifiants fournis servent uniquement au développement local avec des données fictives.
