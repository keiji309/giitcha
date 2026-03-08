import NodeCache from 'node-cache';

const cache = new NodeCache({ stdTTL: 600 });

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

const LANG_COLORS = {
  JavaScript: '#f7df1e', TypeScript: '#3178c6', Python: '#3572A5',
  HTML: '#e34c26', CSS: '#563d7c', Java: '#b07219', 'C++': '#f34b7d',
  Ruby: '#701516', Go: '#00ADD8', Rust: '#dea584', Swift: '#F05138',
  Kotlin: '#A97BFF', PHP: '#4F5D95', 'C#': '#178600', Shell: '#89e051',
  Vue: '#41b883', Dart: '#00B4AB', Scala: '#c22d40', R: '#198CE7'
};

const githubHeaders = {
  'Accept': 'application/vnd.github.v3+json',
  'User-Agent': 'Gitcha-App',
  ...(GITHUB_TOKEN && { 'Authorization': `token ${GITHUB_TOKEN}` })
};

async function githubFetch(url) {
  const response = await fetch(url, { headers: githubHeaders });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'GitHub API error');
  }
  return response.json();
}

async function getAllRepos(username) {
  let allRepos = [];
  let page = 1;
  const perPage = 100;
  
  while (page <= 5) {
    const repos = await githubFetch(
      `https://api.github.com/users/${username}/repos?per_page=${perPage}&page=${page}&sort=updated`
    );
    allRepos = [...allRepos, ...repos];
    if (repos.length < perPage) break;
    page++;
  }
  
  return allRepos;
}

function calculateStats(repos) {
  const langCount = {};
  const langBytes = {};
  let totalStars = 0;
  let totalForks = 0;
  let totalWatchers = 0;
  const reposByYear = {};
  const topicCount = {};

  repos.forEach(repo => {
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;
    totalWatchers += repo.watchers_count || 0;
    
    if (repo.language) {
      langCount[repo.language] = (langCount[repo.language] || 0) + 1;
      langBytes[repo.language] = (langBytes[repo.language] || 0) + (repo.size || 0);
    }
    
    (repo.topics || []).forEach(topic => {
      topicCount[topic] = (topicCount[topic] || 0) + 1;
    });
    
    const year = new Date(repo.created_at).getFullYear();
    reposByYear[year] = (reposByYear[year] || 0) + 1;
  });

  return { totalStars, totalForks, totalWatchers, langCount, langBytes, topicCount, reposByYear };
}

async function getRecentEvents(username) {
  try {
    const events = await githubFetch(`https://api.github.com/users/${username}/events?per_page=30`);
    
    const eventSummary = {
      pushEvents: 0, pullRequestEvents: 0, issueEvents: 0,
      createEvents: 0, watchEvents: 0, forkEvents: 0,
      recentActivity: []
    };
    
    events.forEach(event => {
      switch (event.type) {
        case 'PushEvent': eventSummary.pushEvents++; break;
        case 'PullRequestEvent': eventSummary.pullRequestEvents++; break;
        case 'IssuesEvent': eventSummary.issueEvents++; break;
        case 'CreateEvent': eventSummary.createEvents++; break;
        case 'WatchEvent': eventSummary.watchEvents++; break;
        case 'ForkEvent': eventSummary.forkEvents++; break;
      }
      
      if (eventSummary.recentActivity.length < 10) {
        eventSummary.recentActivity.push({
          type: event.type,
          repo: event.repo?.name,
          createdAt: event.created_at,
          payload: event.payload?.action || event.payload?.ref_type
        });
      }
    });
    
    return eventSummary;
  } catch {
    return null;
  }
}

async function getOrganizations(username) {
  try {
    const orgs = await githubFetch(`https://api.github.com/users/${username}/orgs`);
    return orgs.map(org => ({
      login: org.login,
      avatar: org.avatar_url,
      description: org.description
    }));
  } catch {
    return [];
  }
}

export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { username } = req.query;
  
  if (!username) {
    return res.status(400).json({ error: 'Username is required' });
  }

  const cacheKey = `profile_${username.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  
  if (cached) {
    return res.status(200).json({ ...cached, cached: true });
  }

  try {
    const user = await githubFetch(`https://api.github.com/users/${username}`);
    const repos = await getAllRepos(username);
    const stats = calculateStats(repos);
    
    const [events, orgs] = await Promise.all([
      getRecentEvents(username),
      getOrganizations(username)
    ]);

    const response = {
      user: {
        login: user.login,
        name: user.name,
        avatar_url: user.avatar_url,
        bio: user.bio,
        company: user.company,
        location: user.location,
        blog: user.blog,
        twitter_username: user.twitter_username,
        followers: user.followers,
        following: user.following,
        public_repos: user.public_repos,
        public_gists: user.public_gists,
        created_at: user.created_at,
        html_url: user.html_url
      },
      stats: {
        totalRepos: repos.length,
        ownedRepos: repos.filter(r => !r.fork).length,
        forkedRepos: repos.filter(r => r.fork).length,
        totalStars: stats.totalStars,
        totalForks: stats.totalForks,
        totalWatchers: stats.totalWatchers,
        avgStarsPerRepo: repos.length ? Math.round(stats.totalStars / repos.length * 10) / 10 : 0
      },
      languages: {
        byCount: Object.entries(stats.langCount)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([name, count]) => ({ name, count })),
        bySize: Object.entries(stats.langBytes)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([name, bytes]) => ({ name, bytes }))
      },
      topics: Object.entries(stats.topicCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([name, count]) => ({ name, count })),
      reposByYear: Object.entries(stats.reposByYear)
        .sort((a, b) => a[0] - b[0])
        .map(([year, count]) => ({ year: parseInt(year), count })),
      topRepos: repos
        .sort((a, b) => b.stargazers_count - a.stargazers_count)
        .slice(0, 12)
        .map(r => ({
          name: r.name,
          description: r.description,
          language: r.language,
          stars: r.stargazers_count,
          forks: r.forks_count,
          url: r.html_url,
          topics: r.topics,
          isFork: r.fork,
          isArchived: r.archived,
          pushedAt: r.pushed_at
        })),
      recentRepos: repos
        .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
        .slice(0, 6)
        .map(r => ({
          name: r.name,
          description: r.description,
          language: r.language,
          stars: r.stargazers_count,
          url: r.html_url,
          pushedAt: r.pushed_at
        })),
      events,
      organizations: orgs,
      cached: false
    };

    cache.set(cacheKey, response);
    return res.status(200).json(response);
    
  } catch (error) {
    const status = error.message === 'Not Found' ? 404 : 500;
    return res.status(status).json({ error: error.message || 'Failed to fetch profile' });
  }
}
