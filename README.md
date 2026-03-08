# Gitcha - Advanced GitHub Profile Visualizer

A beautiful GitHub profile analytics dashboard built for Vercel deployment.

## 🚀 Deploy to Vercel

### Option 1: CLI Deploy
```bash
# Install Vercel CLI
npm i -g vercel

# Login to Vercel
vercel login

# Deploy
cd advanced-visualizer
vercel
```

### Option 2: GitHub Integration
1. Push this project to GitHub
2. Go to [vercel.com](https://vercel.com)
3. Click "Import Project"
4. Select your GitHub repo
5. Deploy!

## ⚙️ Environment Variables

For higher GitHub API rate limits (5000 req/hour instead of 60), add a GitHub token:

1. Go to your Vercel project dashboard
2. Navigate to Settings → Environment Variables
3. Add: `GITHUB_TOKEN` = `your_github_personal_access_token`

To create a token:
1. Go to https://github.com/settings/tokens
2. Click "Generate new token (classic)"
3. Select scopes: `public_repo`, `read:user`
4. Copy and add to Vercel

## 📁 Project Structure

```
gitcha/
├── api/                      # Vercel Serverless Functions
│   ├── profile/
│   │   └── [username].js    # /api/profile/:username
│   └── health.js            # /api/health
│
├── public/                   # Static Frontend
│   ├── index.html
│   ├── styles.css
│   └── app.js
│
├── vercel.json              # Vercel configuration
└── package.json
```

## 🔌 API Endpoints

- `GET /api/profile/[username]` - Fetch GitHub profile data
- `GET /api/health` - Health check

## 🛠 Local Development

```bash
# Install Vercel CLI
npm i -g vercel

# Run locally
vercel dev
```

Open http://localhost:3000

## ✨ Features

- 🧑 Complete profile information
- 📊 8 key statistics with animations
- 🌐 Language distribution charts
- ⭐ Stars by repository visualization
- � Repository timeline
- 📁 Top 12 repositories
- � Dark/Light theme
- 📱 Fully responsive

## 📄 License

MIT
# giitcha
