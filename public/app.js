/**
 * GitHub Profile Visualizer - Advanced Frontend
 * Modern JavaScript with ES6+ features
 */

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  API_URL: '/api',  // Vercel serverless functions
  FALLBACK_API: 'https://api.github.com',
  USE_BACKEND: true, // Set to false to use GitHub API directly
  CACHE_TTL: 600000, // 10 minutes in ms
};

// Language colors mapping
const LANG_COLORS = {
  JavaScript: '#f7df1e', TypeScript: '#3178c6', Python: '#3572A5',
  HTML: '#e34c26', CSS: '#563d7c', Java: '#b07219', 'C++': '#f34b7d',
  Ruby: '#701516', Go: '#00ADD8', Rust: '#dea584', Swift: '#F05138',
  Kotlin: '#A97BFF', PHP: '#4F5D95', 'C#': '#178600', Shell: '#89e051',
  Vue: '#41b883', Dart: '#00B4AB', Scala: '#c22d40', R: '#198CE7',
  Jupyter: '#DA5B0B', SCSS: '#c6538c', Dockerfile: '#384d54',
  Makefile: '#427819', Lua: '#000080', Perl: '#0298c3', Haskell: '#5e5086',
  Elixir: '#6e4a7e', Clojure: '#db5855', OCaml: '#3be133',
  'Objective-C': '#438eff', Svelte: '#ff3e00', Zig: '#ec915c'
};

const FALLBACK_COLOR = '#6e7681';

// ============================================
// STATE MANAGEMENT
// ============================================
class Store {
  constructor() {
    this.state = {
      profile: null,
      loading: false,
      error: null,
      theme: localStorage.getItem('theme') || 'dark'
    };
    this.subscribers = [];
  }

  getState() {
    return this.state;
  }

  setState(newState) {
    this.state = { ...this.state, ...newState };
    this.notify();
  }

  subscribe(callback) {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter(sub => sub !== callback);
    };
  }

  notify() {
    this.subscribers.forEach(callback => callback(this.state));
  }
}

const store = new Store();

// ============================================
// API SERVICE
// ============================================
class GitHubService {
  constructor() {
    this.cache = new Map();
  }

  async fetchProfile(username) {
    const cacheKey = username.toLowerCase();
    const cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < CONFIG.CACHE_TTL) {
      return cached.data;
    }

    try {
      if (CONFIG.USE_BACKEND) {
        const response = await fetch(`${CONFIG.API_URL}/profile/${username}`);
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to fetch profile');
        }
        const data = await response.json();
        this.cache.set(cacheKey, { data, timestamp: Date.now() });
        return data;
      } else {
        return await this.fetchFromGitHub(username);
      }
    } catch (error) {
      // Fallback to direct GitHub API if backend fails
      if (CONFIG.USE_BACKEND) {
        console.warn('Backend unavailable, falling back to GitHub API');
        return await this.fetchFromGitHub(username);
      }
      throw error;
    }
  }

  async fetchFromGitHub(username) {
    const [userRes, reposRes] = await Promise.all([
      fetch(`${CONFIG.FALLBACK_API}/users/${username}`),
      fetch(`${CONFIG.FALLBACK_API}/users/${username}/repos?per_page=100&sort=updated`)
    ]);

    const user = await userRes.json();
    const repos = await reposRes.json();

    if (user.message === 'Not Found') {
      throw new Error('User not found. Please check the username.');
    }

    if (!Array.isArray(repos)) {
      throw new Error('Could not fetch repositories.');
    }

    // Process data to match backend format
    return this.processGitHubData(user, repos);
  }

  processGitHubData(user, repos) {
    const langCount = {};
    const langBytes = {};
    let totalStars = 0;
    let totalForks = 0;
    const reposByYear = {};
    const topicCount = {};

    repos.forEach(repo => {
      totalStars += repo.stargazers_count || 0;
      totalForks += repo.forks_count || 0;
      
      if (repo.language) {
        langCount[repo.language] = (langCount[repo.language] || 0) + 1;
        langBytes[repo.language] = (langBytes[repo.language] || 0) + (repo.size || 0);
      }

      const year = new Date(repo.created_at).getFullYear();
      reposByYear[year] = (reposByYear[year] || 0) + 1;

      (repo.topics || []).forEach(topic => {
        topicCount[topic] = (topicCount[topic] || 0) + 1;
      });
    });

    return {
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
        created_at: user.created_at,
        html_url: user.html_url
      },
      stats: {
        totalRepos: repos.length,
        ownedRepos: repos.filter(r => !r.fork).length,
        forkedRepos: repos.filter(r => r.fork).length,
        totalStars,
        totalForks,
        totalWatchers: repos.reduce((sum, r) => sum + (r.watchers_count || 0), 0),
        avgStarsPerRepo: repos.length ? Math.round(totalStars / repos.length * 10) / 10 : 0
      },
      languages: {
        byCount: Object.entries(langCount)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([name, count]) => ({ name, count })),
        bySize: Object.entries(langBytes)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([name, bytes]) => ({ name, bytes }))
      },
      topics: Object.entries(topicCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([name, count]) => ({ name, count })),
      reposByYear: Object.entries(reposByYear)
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
          topics: r.topics || [],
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
      events: null,
      organizations: []
    };
  }
}

const githubService = new GitHubService();

// ============================================
// UI COMPONENTS
// ============================================
const Components = {
  // Profile Card
  renderProfile(data) {
    const { user, stats } = data;
    const joinYear = new Date(user.created_at).getFullYear();
    const yearsOn = new Date().getFullYear() - joinYear;

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>
        <h2 class="section-title">Developer Profile</h2>
      </div>
      <div class="card card-glow profile-card slide-up">
        <div class="profile-avatar">
          <img src="${user.avatar_url}" alt="${user.login}" class="avatar-image" />
          <div class="avatar-ring"></div>
          <div class="avatar-status"></div>
        </div>
        <div class="profile-info">
          <h1 class="profile-name">${user.name || user.login}</h1>
          <p class="profile-username">@${user.login}</p>
          ${user.bio ? `<p class="profile-bio">${this.escapeHtml(user.bio)}</p>` : ''}
          <div class="profile-meta">
            ${user.location ? `
              <div class="meta-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
                <span>${user.location}</span>
              </div>
            ` : ''}
            ${user.company ? `
              <div class="meta-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 21h18M9 8h1M9 12h1M9 16h1M14 8h1M14 12h1M14 16h1"/>
                  <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/>
                </svg>
                <span>${user.company}</span>
              </div>
            ` : ''}
            <div class="meta-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>Joined ${joinYear} (${yearsOn}y)</span>
            </div>
            ${user.blog ? `
              <div class="meta-item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                </svg>
                <a href="${user.blog.startsWith('http') ? user.blog : 'https://' + user.blog}" target="_blank" rel="noopener">
                  ${user.blog.replace(/^https?:\/\//, '')}
                </a>
              </div>
            ` : ''}
            ${user.twitter_username ? `
              <div class="meta-item">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <a href="https://twitter.com/${user.twitter_username}" target="_blank" rel="noopener">
                  @${user.twitter_username}
                </a>
              </div>
            ` : ''}
            <div class="meta-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span>${this.formatNumber(user.followers)} followers · ${user.following} following</span>
            </div>
          </div>
        </div>
        <div class="profile-actions">
          <a href="${user.html_url}" target="_blank" rel="noopener" class="profile-btn profile-btn-primary">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
            </svg>
            View Profile
          </a>
          <button class="profile-btn profile-btn-secondary" onclick="navigator.clipboard.writeText('${user.html_url}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
            Copy Link
          </button>
        </div>
      </div>
    `;
  },

  // Stats Grid
  renderStats(data) {
    const { stats, user } = data;
    const statItems = [
      { 
        value: stats.totalRepos, 
        label: 'Repositories', 
        icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
        color: 'var(--accent-primary)',
        bg: 'rgba(99, 102, 241, 0.1)'
      },
      { 
        value: stats.totalStars, 
        label: 'Total Stars', 
        icon: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
        color: 'var(--accent-yellow)',
        bg: 'rgba(251, 191, 36, 0.1)'
      },
      { 
        value: stats.totalForks, 
        label: 'Total Forks', 
        icon: '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9M12 12v3"/>',
        color: 'var(--accent-cyan)',
        bg: 'rgba(34, 211, 238, 0.1)'
      },
      { 
        value: user.followers, 
        label: 'Followers', 
        icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
        color: 'var(--accent-emerald)',
        bg: 'rgba(16, 185, 129, 0.1)'
      },
      { 
        value: stats.ownedRepos, 
        label: 'Owned Repos', 
        icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
        color: 'var(--accent-secondary)',
        bg: 'rgba(139, 92, 246, 0.1)'
      },
      { 
        value: stats.forkedRepos, 
        label: 'Forked Repos', 
        icon: '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
        color: 'var(--accent-orange)',
        bg: 'rgba(249, 115, 22, 0.1)'
      },
      { 
        value: stats.avgStarsPerRepo, 
        label: 'Avg Stars/Repo', 
        icon: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
        color: 'var(--accent-pink)',
        bg: 'rgba(236, 72, 153, 0.1)'
      },
      { 
        value: user.public_gists || 0, 
        label: 'Public Gists', 
        icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
        color: 'var(--accent-tertiary)',
        bg: 'rgba(168, 85, 247, 0.1)'
      }
    ];

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
          </svg>
        </div>
        <h2 class="section-title">Statistics Overview</h2>
      </div>
      <div class="stats-grid">
        ${statItems.map((stat, i) => `
          <div class="card stat-card slide-up stagger-${Math.min(i + 1, 6)}" style="--stat-color: ${stat.color}; --stat-bg: ${stat.bg}">
            <div class="stat-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${stat.icon}</svg>
            </div>
            <div class="stat-value">${this.formatNumber(stat.value)}</div>
            <div class="stat-label">${stat.label}</div>
          </div>
        `).join('')}
      </div>
    `;
  },

  // Charts
  renderCharts(data) {
    const { languages, reposByYear, topRepos } = data;
    const totalLangs = languages.byCount.reduce((sum, l) => sum + l.count, 0);

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>
          </svg>
        </div>
        <h2 class="section-title">Code Analytics</h2>
      </div>
      <div class="charts-grid">
        <!-- Language Distribution Bar -->
        <div class="card chart-card slide-up stagger-1">
          <div class="chart-header">
            <div>
              <h3 class="chart-title">Language Distribution</h3>
              <p class="chart-subtitle">Based on repository count</p>
            </div>
          </div>
          <div class="lang-bars">
            ${languages.byCount.slice(0, 8).map(lang => {
              const percent = Math.round(lang.count / totalLangs * 100);
              const color = LANG_COLORS[lang.name] || FALLBACK_COLOR;
              return `
                <div class="lang-item">
                  <span class="lang-name">${lang.name}</span>
                  <div class="lang-bar-container">
                    <div class="lang-bar" style="width: ${percent}%; background: ${color};" data-percent="${percent}"></div>
                  </div>
                  <span class="lang-percent">${percent}%</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Language Pie Chart -->
        <div class="card chart-card slide-up stagger-2">
          <div class="chart-header">
            <div>
              <h3 class="chart-title">Language Breakdown</h3>
              <p class="chart-subtitle">Doughnut visualization</p>
            </div>
          </div>
          <div class="chart-canvas">
            <canvas id="langPieChart"></canvas>
          </div>
        </div>

        <!-- Stars by Repo -->
        <div class="card chart-card slide-up stagger-3">
          <div class="chart-header">
            <div>
              <h3 class="chart-title">Stars by Repository</h3>
              <p class="chart-subtitle">Top starred repositories</p>
            </div>
          </div>
          <div class="chart-canvas">
            <canvas id="starsBarChart"></canvas>
          </div>
        </div>

        <!-- Repos by Year -->
        <div class="card chart-card slide-up stagger-4">
          <div class="chart-header">
            <div>
              <h3 class="chart-title">Repository Timeline</h3>
              <p class="chart-subtitle">Repos created per year</p>
            </div>
          </div>
          <div class="chart-canvas">
            <canvas id="timelineChart"></canvas>
          </div>
        </div>
      </div>
    `;
  },

  // Activity Section
  renderActivity(data) {
    const { events, recentRepos } = data;
    
    if (!events && !recentRepos?.length) return '';

    const activityIcons = {
      PushEvent: { icon: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>', color: 'var(--accent-emerald)', bg: 'rgba(16, 185, 129, 0.1)' },
      PullRequestEvent: { icon: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/>', color: 'var(--accent-cyan)', bg: 'rgba(34, 211, 238, 0.1)' },
      IssuesEvent: { icon: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>', color: 'var(--accent-orange)', bg: 'rgba(249, 115, 22, 0.1)' },
      CreateEvent: { icon: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>', color: 'var(--accent-primary)', bg: 'rgba(99, 102, 241, 0.1)' },
      WatchEvent: { icon: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>', color: 'var(--accent-yellow)', bg: 'rgba(251, 191, 36, 0.1)' },
      ForkEvent: { icon: '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9M12 12v3"/>', color: 'var(--accent-secondary)', bg: 'rgba(139, 92, 246, 0.1)' }
    };

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
          </svg>
        </div>
        <h2 class="section-title">Recent Activity</h2>
      </div>
      <div class="activity-grid">
        ${events ? `
          <div class="card slide-up stagger-1">
            <h3 class="chart-title" style="margin-bottom: 16px;">Event Summary</h3>
            <div class="event-summary">
              <div class="event-stat">
                <div class="event-value">${events.pushEvents}</div>
                <div class="event-label">Pushes</div>
              </div>
              <div class="event-stat">
                <div class="event-value">${events.pullRequestEvents}</div>
                <div class="event-label">PRs</div>
              </div>
              <div class="event-stat">
                <div class="event-value">${events.issueEvents}</div>
                <div class="event-label">Issues</div>
              </div>
              <div class="event-stat">
                <div class="event-value">${events.createEvents}</div>
                <div class="event-label">Creates</div>
              </div>
              <div class="event-stat">
                <div class="event-value">${events.watchEvents}</div>
                <div class="event-label">Stars</div>
              </div>
              <div class="event-stat">
                <div class="event-value">${events.forkEvents}</div>
                <div class="event-label">Forks</div>
              </div>
            </div>
          </div>
        ` : ''}
        
        ${events?.recentActivity?.length ? `
          <div class="card slide-up stagger-2">
            <h3 class="chart-title" style="margin-bottom: 16px;">Activity Timeline</h3>
            <div class="activity-list">
              ${events.recentActivity.slice(0, 6).map(event => {
                const config = activityIcons[event.type] || activityIcons.CreateEvent;
                const repoName = event.repo?.split('/')[1] || event.repo;
                return `
                  <div class="activity-item" style="--activity-color: ${config.color}; --activity-bg: ${config.bg}">
                    <div class="activity-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${config.icon}</svg>
                    </div>
                    <div class="activity-content">
                      <p class="activity-text">
                        <strong>${event.type.replace('Event', '')}</strong> on <strong>${repoName}</strong>
                        ${event.payload ? `(${event.payload})` : ''}
                      </p>
                      <p class="activity-time">${this.timeAgo(event.createdAt)}</p>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  // Repositories Grid
  renderRepos(data) {
    const { topRepos } = data;

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
          </svg>
        </div>
        <h2 class="section-title">Top Repositories</h2>
      </div>
      <div class="repos-grid">
        ${topRepos.map((repo, i) => {
          const langColor = LANG_COLORS[repo.language] || FALLBACK_COLOR;
          return `
            <a href="${repo.url}" target="_blank" rel="noopener" class="card card-glow repo-card slide-up stagger-${Math.min(i + 1, 6)}">
              <div class="repo-header">
                <div class="repo-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    ${repo.isFork ? '<circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9M12 12v3"/>' : '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>'}
                  </svg>
                </div>
                <div class="repo-badges">
                  ${repo.isArchived ? '<span class="repo-badge" style="--badge-bg: rgba(239, 68, 68, 0.1); --badge-color: #f87171;">Archived</span>' : ''}
                  ${repo.isFork ? '<span class="repo-badge" style="--badge-bg: rgba(139, 92, 246, 0.1); --badge-color: var(--accent-secondary);">Fork</span>' : ''}
                </div>
              </div>
              <h3 class="repo-name">
                ${repo.name}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>
                </svg>
              </h3>
              <p class="repo-description">${repo.description || 'No description provided.'}</p>
              ${repo.topics?.length ? `
                <div class="repo-topics">
                  ${repo.topics.slice(0, 4).map(topic => `<span class="topic-tag">${topic}</span>`).join('')}
                </div>
              ` : ''}
              <div class="repo-footer">
                ${repo.language ? `
                  <div class="repo-lang">
                    <span class="lang-dot" style="background: ${langColor}"></span>
                    ${repo.language}
                  </div>
                ` : '<div></div>'}
                <div class="repo-stats">
                  <span class="repo-stat">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                    </svg>
                    ${this.formatNumber(repo.stars)}
                  </span>
                  <span class="repo-stat">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/>
                      <path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9M12 12v3"/>
                    </svg>
                    ${this.formatNumber(repo.forks)}
                  </span>
                </div>
              </div>
            </a>
          `;
        }).join('')}
      </div>
    `;
  },

  // Organizations
  renderOrgs(data) {
    const { organizations } = data;
    
    if (!organizations?.length) return '';

    return `
      <div class="section-header">
        <div class="section-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
        </div>
        <h2 class="section-title">Organizations</h2>
      </div>
      <div class="orgs-grid">
        ${organizations.map((org, i) => `
          <a href="https://github.com/${org.login}" target="_blank" rel="noopener" class="org-card slide-up stagger-${Math.min(i + 1, 6)}">
            <img src="${org.avatar}" alt="${org.login}" class="org-avatar" />
            <span class="org-name">${org.login}</span>
          </a>
        `).join('')}
      </div>
    `;
  },

  // Helper Methods
  formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  timeAgo(date) {
    const seconds = Math.floor((new Date() - new Date(date)) / 1000);
    const intervals = [
      { label: 'year', seconds: 31536000 },
      { label: 'month', seconds: 2592000 },
      { label: 'week', seconds: 604800 },
      { label: 'day', seconds: 86400 },
      { label: 'hour', seconds: 3600 },
      { label: 'minute', seconds: 60 }
    ];

    for (const interval of intervals) {
      const count = Math.floor(seconds / interval.seconds);
      if (count >= 1) {
        return `${count} ${interval.label}${count > 1 ? 's' : ''} ago`;
      }
    }
    return 'Just now';
  }
};

// ============================================
// CHART MANAGER
// ============================================
class ChartManager {
  constructor() {
    this.charts = {};
    this.defaultOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.95)',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          borderWidth: 1,
          titleFont: { family: "'Inter', sans-serif", size: 13, weight: '600' },
          bodyFont: { family: "'JetBrains Mono', monospace", size: 12 },
          padding: 12,
          cornerRadius: 8,
          displayColors: true,
          boxPadding: 4
        }
      }
    };
  }

  destroyAll() {
    Object.values(this.charts).forEach(chart => chart?.destroy());
    this.charts = {};
  }

  createLangPieChart(data) {
    const ctx = document.getElementById('langPieChart')?.getContext('2d');
    if (!ctx) return;

    const langs = data.languages.byCount.slice(0, 8);
    const total = langs.reduce((sum, l) => sum + l.count, 0);

    this.charts.langPie = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: langs.map(l => l.name),
        datasets: [{
          data: langs.map(l => l.count),
          backgroundColor: langs.map(l => LANG_COLORS[l.name] || FALLBACK_COLOR),
          borderWidth: 2,
          borderColor: 'rgba(10, 10, 15, 1)',
          hoverBorderColor: 'rgba(255, 255, 255, 0.2)',
          hoverOffset: 8
        }]
      },
      options: {
        ...this.defaultOptions,
        cutout: '65%',
        plugins: {
          ...this.defaultOptions.plugins,
          tooltip: {
            ...this.defaultOptions.plugins.tooltip,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${Math.round(ctx.raw / total * 100)}% (${ctx.raw} repos)`
            }
          }
        }
      }
    });
  }

  createStarsBarChart(data) {
    const ctx = document.getElementById('starsBarChart')?.getContext('2d');
    if (!ctx) return;

    const repos = data.topRepos.filter(r => r.stars > 0).slice(0, 8);

    this.charts.starsBar = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: repos.map(r => r.name.length > 12 ? r.name.slice(0, 12) + '…' : r.name),
        datasets: [{
          data: repos.map(r => r.stars),
          backgroundColor: repos.map((_, i) => {
            const colors = ['#f97316', '#fb923c', '#fbbf24', '#22d3ee', '#6366f1', '#8b5cf6', '#a855f7', '#ec4899'];
            return colors[i % colors.length];
          }),
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        ...this.defaultOptions,
        indexAxis: 'y',
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.04)', drawBorder: false },
            ticks: { color: '#64748b', font: { family: "'JetBrains Mono', monospace", size: 10 } }
          },
          y: {
            grid: { display: false },
            ticks: { color: '#94a3b8', font: { family: "'JetBrains Mono', monospace", size: 11 } }
          }
        },
        plugins: {
          ...this.defaultOptions.plugins,
          tooltip: {
            ...this.defaultOptions.plugins.tooltip,
            callbacks: {
              label: (ctx) => ` ⭐ ${ctx.raw.toLocaleString()} stars`
            }
          }
        }
      }
    });
  }

  createTimelineChart(data) {
    const ctx = document.getElementById('timelineChart')?.getContext('2d');
    if (!ctx) return;

    const years = data.reposByYear;

    this.charts.timeline = new Chart(ctx, {
      type: 'line',
      data: {
        labels: years.map(y => y.year),
        datasets: [{
          data: years.map(y => y.count),
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.1)',
          fill: true,
          tension: 0.4,
          pointBackgroundColor: '#6366f1',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6
        }]
      },
      options: {
        ...this.defaultOptions,
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.04)', drawBorder: false },
            ticks: { color: '#64748b', font: { family: "'JetBrains Mono', monospace", size: 10 } }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.04)', drawBorder: false },
            ticks: { 
              color: '#64748b', 
              font: { family: "'JetBrains Mono', monospace", size: 10 },
              stepSize: 1
            },
            beginAtZero: true
          }
        },
        plugins: {
          ...this.defaultOptions.plugins,
          tooltip: {
            ...this.defaultOptions.plugins.tooltip,
            callbacks: {
              label: (ctx) => ` ${ctx.raw} repositories created`
            }
          }
        }
      }
    });
  }

  initCharts(data) {
    // Delay to ensure DOM is ready
    requestAnimationFrame(() => {
      this.createLangPieChart(data);
      this.createStarsBarChart(data);
      this.createTimelineChart(data);
      
      // Animate language bars
      document.querySelectorAll('.lang-bar').forEach(bar => {
        const percent = bar.dataset.percent;
        bar.style.width = '0%';
        setTimeout(() => {
          bar.style.width = `${percent}%`;
        }, 100);
      });
    });
  }
}

const chartManager = new ChartManager();

// ============================================
// APP CONTROLLER
// ============================================
class App {
  constructor() {
    this.elements = {};
    this.init();
  }

  init() {
    this.cacheElements();
    this.bindEvents();
    this.initTheme();
    this.initParticles();
    this.initScrollEffects();
  }

  cacheElements() {
    this.elements = {
      usernameInput: document.getElementById('usernameInput'),
      searchBtn: document.getElementById('searchBtn'),
      loadingContainer: document.getElementById('loadingContainer'),
      loadingStatus: document.getElementById('loadingStatus'),
      errorContainer: document.getElementById('errorContainer'),
      errorMsg: document.getElementById('errorMsg'),
      resultsSection: document.getElementById('resultsSection'),
      heroSection: document.getElementById('heroSection'),
      scrollIndicator: document.getElementById('scrollIndicator'),
      themeToggle: document.getElementById('themeToggle'),
      // Section containers
      profileSection: document.getElementById('profileSection'),
      statsSection: document.getElementById('statsSection'),
      chartsSection: document.getElementById('chartsSection'),
      activitySection: document.getElementById('activitySection'),
      reposSection: document.getElementById('reposSection'),
      orgsSection: document.getElementById('orgsSection')
    };
  }

  bindEvents() {
    // Search
    this.elements.searchBtn.addEventListener('click', () => this.handleSearch());
    this.elements.usernameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.handleSearch();
    });

    // Suggestions
    document.querySelectorAll('.suggestion-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        this.elements.usernameInput.value = chip.dataset.username;
        this.handleSearch();
      });
    });

    // Theme toggle
    this.elements.themeToggle.addEventListener('click', () => this.toggleTheme());

    // Scroll effects
    window.addEventListener('scroll', () => this.handleScroll());
  }

  initTheme() {
    const theme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
  }

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  }

  initParticles() {
    if (typeof tsParticles !== 'undefined') {
      tsParticles.load('particles', {
        particles: {
          number: { value: 50, density: { enable: true, area: 800 } },
          color: { value: ['#6366f1', '#8b5cf6', '#22d3ee'] },
          opacity: { value: 0.3, random: true },
          size: { value: 2, random: true },
          move: {
            enable: true,
            speed: 0.5,
            direction: 'none',
            outModes: 'out'
          },
          links: {
            enable: true,
            distance: 150,
            color: '#6366f1',
            opacity: 0.1,
            width: 1
          }
        },
        interactivity: {
          events: {
            onHover: { enable: true, mode: 'grab' }
          },
          modes: {
            grab: { distance: 140, links: { opacity: 0.3 } }
          }
        }
      });
    }
  }

  initScrollEffects() {
    // Nav scroll effect
    const nav = document.querySelector('.nav');
    
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          nav.classList.toggle('scrolled', !entry.isIntersecting);
        });
      },
      { threshold: 0.9 }
    );
    
    observer.observe(this.elements.heroSection);
  }

  handleScroll() {
    const scrollY = window.scrollY;
    
    // Hide scroll indicator when scrolled
    if (this.elements.scrollIndicator) {
      this.elements.scrollIndicator.style.opacity = scrollY > 100 ? '0' : '1';
    }
  }

  async handleSearch() {
    const username = this.elements.usernameInput.value.trim();
    if (!username) {
      this.showError('Please enter a GitHub username');
      return;
    }

    this.showLoading();
    
    try {
      this.updateLoadingStatus('Fetching profile data...');
      const data = await githubService.fetchProfile(username);
      
      this.updateLoadingStatus('Rendering visualizations...');
      await this.renderResults(data);
      
      this.hideLoading();
      this.showResults();
      
      // Scroll to results
      setTimeout(() => {
        this.elements.profileSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 300);
      
    } catch (error) {
      this.hideLoading();
      this.showError(error.message);
    }
  }

  async renderResults(data) {
    // Destroy existing charts
    chartManager.destroyAll();

    // Render all sections
    this.elements.profileSection.innerHTML = Components.renderProfile(data);
    this.elements.statsSection.innerHTML = Components.renderStats(data);
    this.elements.chartsSection.innerHTML = Components.renderCharts(data);
    this.elements.activitySection.innerHTML = Components.renderActivity(data);
    this.elements.reposSection.innerHTML = Components.renderRepos(data);
    this.elements.orgsSection.innerHTML = Components.renderOrgs(data);

    // Initialize charts after DOM update
    await new Promise(resolve => setTimeout(resolve, 100));
    chartManager.initCharts(data);

    // Trigger animations with GSAP if available
    if (typeof gsap !== 'undefined') {
      gsap.from('.slide-up', {
        y: 30,
        opacity: 0,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power3.out'
      });
    }
  }

  showLoading() {
    this.elements.searchBtn.classList.add('loading');
    this.elements.searchBtn.disabled = true;
    this.elements.loadingContainer.classList.add('show');
    this.elements.errorContainer.classList.remove('show');
    this.elements.resultsSection.classList.remove('show');
  }

  hideLoading() {
    this.elements.searchBtn.classList.remove('loading');
    this.elements.searchBtn.disabled = false;
    this.elements.loadingContainer.classList.remove('show');
  }

  updateLoadingStatus(status) {
    this.elements.loadingStatus.textContent = status;
  }

  showResults() {
    this.elements.resultsSection.classList.add('show');
  }

  showError(message) {
    this.elements.errorMsg.textContent = message;
    this.elements.errorContainer.classList.add('show');
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
      this.elements.errorContainer.classList.remove('show');
    }, 5000);
  }
}

// ============================================
// INITIALIZE APP
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  window.app = new App();
});

// Register Chart.js defaults
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.color = '#94a3b8';
