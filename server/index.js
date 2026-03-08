import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import NodeCache from 'node-cache';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

// Cache for 10 minutes
const cache = new NodeCache({ stdTTL: 600 });

// Middleware
app.use(cors());
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api', limiter);

// GitHub API headers
const githubHeaders = {
  'Accept': 'application/vnd.github.v3+json',
  ...(GITHUB_TOKEN && { 'Authorization': `token ${GITHUB_TOKEN}` })
};

// Fetch with error handling
async function githubFetch(url) {
  const response = await fetch(url, { headers: githubHeaders });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'GitHub API error');
  }
  return response.json();
}

// Get all repos with pagination
async function getAllRepos(username) {
  let allRepos = [];
  let page = 1;
  const perPage = 100;
  
  while (true) {
    const repos = await githubFetch(
      `https://api.github.com/users/${username}/repos?per_page=${perPage}&page=${page}&sort=updated`
    );
    allRepos = [...allRepos, ...repos];
    if (repos.length < perPage) break;
    page++;
    if (page > 10) break; // Safety limit
  }
  
  return allRepos;
}

// Calculate contribution stats
function calculateStats(repos) {
  const langBytes = {};
  const langCount = {};
  let totalStars = 0;
  let totalForks = 0;
  let totalWatchers = 0;
  let totalSize = 0;
  const topicCount = {};
  const reposByYear = {};
  const licenseCount = {};
  
  repos.forEach(repo => {
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;
    totalWatchers += repo.watchers_count || 0;
    totalSize += repo.size || 0;
    
    if (repo.language) {
      langCount[repo.language] = (langCount[repo.language] || 0) + 1;
      langBytes[repo.language] = (langBytes[repo.language] || 0) + (repo.size || 0);
    }
    
    (repo.topics || []).forEach(topic => {
      topicCount[topic] = (topicCount[topic] || 0) + 1;
    });
    
    const year = new Date(repo.created_at).getFullYear();
    reposByYear[year] = (reposByYear[year] || 0) + 1;
    
    if (repo.license?.name) {
      licenseCount[repo.license.name] = (licenseCount[repo.license.name] || 0) + 1;
    }
  });
  
  return {
    totalStars,
    totalForks,
    totalWatchers,
    totalSize,
    langCount,
    langBytes,
    topicCount,
    reposByYear,
    licenseCount
  };
}

// Get contribution activity (last year commits approximation)
async function getContributionActivity(username, repos) {
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  
  // Get commit activity for top 5 repos
  const topRepos = repos
    .filter(r => !r.fork)
    .sort((a, b) => b.pushed_at.localeCompare(a.pushed_at))
    .slice(0, 5);
  
  const activityPromises = topRepos.map(async repo => {
    try {
      const commits = await githubFetch(
        `https://api.github.com/repos/${username}/${repo.name}/commits?author=${username}&since=${oneYearAgo.toISOString()}&per_page=100`
      );
      return { repo: repo.name, commits: commits.length };
    } catch {
      return { repo: repo.name, commits: 0 };
    }
  });
  
  return Promise.all(activityPromises);
}

// Get recent events
async function getRecentEvents(username) {
  try {
    const events = await githubFetch(
      `https://api.github.com/users/${username}/events?per_page=30`
    );
    
    const eventSummary = {
      pushEvents: 0,
      pullRequestEvents: 0,
      issueEvents: 0,
      createEvents: 0,
      watchEvents: 0,
      forkEvents: 0,
      recentActivity: []
    };
    
    events.forEach(event => {
      switch (event.type) {
        case 'PushEvent':
          eventSummary.pushEvents++;
          break;
        case 'PullRequestEvent':
          eventSummary.pullRequestEvents++;
          break;
        case 'IssuesEvent':
          eventSummary.issueEvents++;
          break;
        case 'CreateEvent':
          eventSummary.createEvents++;
          break;
        case 'WatchEvent':
          eventSummary.watchEvents++;
          break;
        case 'ForkEvent':
          eventSummary.forkEvents++;
          break;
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

// Get organizations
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

// Main profile endpoint
app.get('/api/profile/:username', async (req, res) => {
  const { username } = req.params;
  const cacheKey = `profile_${username.toLowerCase()}`;
  
  // Check cache
  const cached = cache.get(cacheKey);
  if (cached) {
    return res.json({ ...cached, cached: true });
  }
  
  try {
    // Fetch user profile
    const user = await githubFetch(`https://api.github.com/users/${username}`);
    
    // Fetch all repos
    const repos = await getAllRepos(username);
    
    // Calculate stats
    const stats = calculateStats(repos);
    
    // Fetch additional data in parallel
    const [events, orgs] = await Promise.all([
      getRecentEvents(username),
      getOrganizations(username)
    ]);
    
    // Prepare response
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
        email: user.email,
        hireable: user.hireable,
        followers: user.followers,
        following: user.following,
        public_repos: user.public_repos,
        public_gists: user.public_gists,
        created_at: user.created_at,
        updated_at: user.updated_at,
        html_url: user.html_url
      },
      stats: {
        totalRepos: repos.length,
        ownedRepos: repos.filter(r => !r.fork).length,
        forkedRepos: repos.filter(r => r.fork).length,
        totalStars: stats.totalStars,
        totalForks: stats.totalForks,
        totalWatchers: stats.totalWatchers,
        totalSizeKB: stats.totalSize,
        avgStarsPerRepo: repos.length ? Math.round(stats.totalStars / repos.length * 10) / 10 : 0,
        avgForksPerRepo: repos.length ? Math.round(stats.totalForks / repos.length * 10) / 10 : 0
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
      licenses: Object.entries(stats.licenseCount)
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count })),
      topRepos: repos
        .sort((a, b) => b.stargazers_count - a.stargazers_count)
        .slice(0, 12)
        .map(r => ({
          name: r.name,
          description: r.description,
          language: r.language,
          stars: r.stargazers_count,
          forks: r.forks_count,
          watchers: r.watchers_count,
          url: r.html_url,
          homepage: r.homepage,
          topics: r.topics,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          pushedAt: r.pushed_at,
          isFork: r.fork,
          isArchived: r.archived,
          license: r.license?.spdx_id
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
    
    // Cache the response
    cache.set(cacheKey, response);
    
    res.json(response);
  } catch (error) {
    res.status(error.message === 'Not Found' ? 404 : 500).json({
      error: error.message || 'Failed to fetch profile'
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Get rate limit status
app.get('/api/rate-limit', async (req, res) => {
  try {
    const response = await fetch('https://api.github.com/rate_limit', {
      headers: githubHeaders
    });
    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch rate limit' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 GitHub Visualizer API running on port ${PORT}`);
  console.log(`   Token configured: ${!!GITHUB_TOKEN}`);
});
