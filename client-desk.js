(function () {
  'use strict';

  var client = null;
  var clientInitialization = null;
  var portalRoot = null;
  var activeProfile = null;
  var progressChannel = null;
  var profileAccessChannel = null;
  var profileAccessUserId = '';
  var profileAccessRefreshTimer = null;
  var staffAgreementExpiryTimer = null;
  var progressRefreshTimer = null;
  var announcementRefreshTimer = null;
  var currentPortalSection = 'Dashboard';
  var currentPortalPage = 'dashboard';
  var pendingProjectOpen = '';
  var pendingProjectSection = '';
  var pendingProjectStep = '';
  var pendingTeamMessageOpen = '';
  var selectedTeamConversation = 'group';
  var selectedTeamChatTab = 'all';
  var teamChatMobileOpen = false;
  var teamChatSearch = '';
  var pendingTeamMessageDraft = '';
  var calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  var calendarSelectedDay = '';
  var calendarQuery = '';
  var portalTheme = 'dark';
  var projectCache = [];
  var relatedData = {};
  var notificationState = { read: [], archived: [], showEarlier: false, showAll: false };
  var notificationStorageKey = '';
  var publicAnnouncementRows = [];
  var publicAnnouncementDismissed = [];
  var publicAnnouncementClosed = [];
  var publicAnnouncementLoading = false;
  var publicAnnouncementHasLoaded = false;
  var dashboardStorageKey = '';
  var dashboardPreferences = { order: [], hidden: [] };
  var projectPipelineState = { query: '', status: 'all', category: 'all', assignee: 'all', sort: 'attention', page: 1 };
  var projectPipelineView = 'list';
  var projectViewStorageKey = '';
  var taskQueueState = { query: '', status: 'open', assignee: 'all', due: 'all', sort: 'due', page: 1 };
  var teamDirectoryState = { query: '', role: 'all', page: 1 };
  var portalListPageSize = 20;
  var studentCourseState = {
    activeLesson: 0,
    activeCategory: 'all',
    courseQuery: '',
    courseDomain: 'all',
    selectedCourseChapter: '',
    quizAnswers: {},
    quizSubmitted: false,
    explorerProtocol: 'http',
    explorerEvent: 0,
    explorerPlaying: false,
    explorerSpeed: 1,
    explorerMode: 'network',
    explorerCategory: 'all',
    explorerLayer: 'all',
    explorerSearch: '',
    explorerTimer: null
  };
  var categories = [
    ['web', 'Web development'],
    ['it_support', 'IT support'],
    ['security', 'Security setup']
  ];
  var serviceCart = [];
  var serviceCatalog = [
    { id: 'consultation', title: 'Consultation', group: 'Planning & support', category: 'it_support', price: 'Quote after discussion', description: 'Talk through your goals, constraints, and the best next step.' },
    { id: 'it-support', title: 'IT support', group: 'Planning & support', category: 'it_support', price: 'Quoted to scope', description: 'Practical troubleshooting for devices, software, accounts, and connectivity.' },
    { id: 'security-setup', title: 'Security setup', group: 'Planning & support', category: 'security', price: 'Quoted after review', description: 'Account protection, updates, backups, and safer configuration.' },
    { id: 'landing-page', title: 'One-page landing website', group: 'Web & creative', category: 'web', price: 'R1,500–R3,000', description: 'A focused, responsive page for a service, campaign, or small business.' },
    { id: 'multi-page-website', title: 'Small multi-page website', group: 'Web & creative', category: 'web', price: 'R3,500–R7,500', description: 'A small website of up to five pages; final scope is confirmed in your quote.' },
    { id: 'website-updates', title: 'Website updates', group: 'Web & creative', category: 'web', price: 'R250 per hour', description: 'Content changes, fixes, and practical improvements to an existing website.' },
    { id: 'video-editing', title: 'Video editing', group: 'Web & creative', category: 'web', price: 'Quote required', description: 'Editing, cleanup, and delivery scoped around your footage and goals.' },
    { id: 'app-development', title: 'App development', group: 'Web & creative', category: 'web', price: 'Quote required', description: 'Plan and build a web app or a practical digital workflow.' },
    { id: 'deployment-setup', title: 'Deployment or project setup', group: 'Web & creative', category: 'web', price: 'From R500', description: 'Basic setup and deployment; third-party fees are separate.' },
    { id: 'feature-integration', title: 'Feature or integration', group: 'Web & creative', category: 'web', price: 'From R800; quoted after review', description: 'Add a scoped feature or connect an external service.' },
    { id: 'special-hourly', title: 'Special or hourly work', group: 'Custom work', category: 'it_support', price: 'Hourly; rate confirmed in quote', description: 'For work that does not fit a listed service. Describe the need; hours and rate are agreed before work.' }
  ];
  var messageReactionEmojis = ['👍', '❤️', '😂', '🎉', '👀'];
  var statuses = [
    ['received', 'Request Received'],
    ['scoping', 'Scoping'],
    ['awaiting_approval', 'Awaiting Approval'],
    ['awaiting_payment', 'Awaiting Payment'],
    ['awaiting_customer', 'Awaiting Client Feedback'],
    ['in_progress', 'In Progress'],
    ['review', 'Under Review'],
    ['handover', 'Handover'],
    ['complete', 'Completed'],
    ['paused', 'On Hold']
  ];
  var stepStatuses = [
    ['not_started', 'Not Started'],
    ['in_progress', 'In Progress'],
    ['in_review', 'Under Review'],
    ['done', 'Completed']
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function renderAttentionPanel() {
    var actions = [];
    function addAction(projectId, label, section, stepId) {
      if (actions.length >= (activeProfile.role === 'customer' ? 1 : 5) || !projectId) return;
      actions.push({ projectId: projectId, label: label, section: section || '', stepId: stepId || '' });
    }
    if (activeProfile.role === 'owner') {
      projectCache.filter(function (project) { return ['received', 'awaiting_approval'].indexOf(project.status) !== -1; })
        .slice(0, 5).forEach(function (project) { addAction(project.id, 'Review request: ' + project.title, 'management'); });
      (relatedData.steps || []).filter(function (step) { return step.status === 'in_review'; }).forEach(function (step) {
        var project = projectCache.find(function (item) { return item.id === step.project_id; });
        if (project) addAction(project.id, 'Review deliverable: ' + step.title, 'deliverables', step.id);
      });
    } else if (activeProfile.role === 'freelancer') {
      (relatedData.steps || []).filter(function (step) {
        return step.owner_id === activeProfile.id && step.status !== 'done';
      }).forEach(function (step) {
        var project = projectCache.find(function (item) { return item.id === step.project_id; });
        if (project) addAction(project.id, 'Update task: ' + step.title, 'deliverables', step.id);
      });
    } else {
      (relatedData.steps || []).filter(function (step) { return step.status === 'in_review'; }).forEach(function (step) {
        var project = projectCache.find(function (item) { return item.id === step.project_id; });
        if (project) addAction(project.id, activeProfile.role === 'customer' ? 'A deliverable is ready for your approval' : 'Review deliverable: ' + step.title, 'deliverables', step.id);
      });
      (relatedData.checklist || []).filter(function (item) { return item.owner_kind === 'customer' && !item.completed_at; })
        .forEach(function (item) {
          var project = projectCache.find(function (project) { return project.id === item.project_id; });
          if (project) addAction(project.id, activeProfile.role === 'customer' ? 'A project item needs your attention' : 'Complete checklist: ' + item.title, 'checklist');
        });
      (relatedData.quotes || []).filter(function (quote) { return quote.status === 'sent'; }).forEach(function (quote) {
        var project = projectCache.find(function (item) { return item.id === quote.project_id; });
        if (project) addAction(project.id, activeProfile.role === 'customer' ? 'A project quote is ready for your review' : 'Review project quote', 'billing');
      });
    }
    var actionList = actions.length
      ? '<ul>' + actions.map(function (action) {
        var targetPage = activeProfile.role === 'freelancer' ? 'tasks' : 'projects';
        var linkLabel = action.section === 'billing' ? 'Review quote'
          : action.section === 'checklist' ? 'View item'
            : action.stepId ? (activeProfile.role === 'freelancer' ? 'Open task' : 'Review deliverable')
              : action.section === 'management' ? 'Review request' : 'Open project';
        return '<li><span>' + escapeHtml(action.label) + '</span><a href="#portal-' + targetPage + '" data-portal-page="' + targetPage + '" data-open-project="' + escapeHtml(action.projectId) + '" data-open-section="' + escapeHtml(action.section || 'deliverables') + '"' + (action.stepId ? ' data-open-step="' + escapeHtml(action.stepId) + '"' : '') + '>' + linkLabel + '</a></li>';
      }).join('') + '</ul>'
      : '<p class="client-desk-footnote">You’re all caught up. No action is needed right now.</p>';
    return '<section class="client-desk-attention" aria-labelledby="attention-heading"><div class="client-desk-attention-heading"><h2 id="attention-heading">Next steps</h2></div>' + actionList + '</section>';
  }

  function renderSummaryStrip() {
    var active = projectCache.filter(function (project) { return ['complete', 'paused'].indexOf(project.status) === -1; }).length;
    var approvals = (relatedData.steps || []).filter(function (step) {
      return step.status === 'in_review' && (activeProfile.role !== 'freelancer' || step.owner_id === activeProfile.id);
    }).length;
    if (activeProfile.role === 'owner') {
      var openSteps = (relatedData.steps || []).filter(function (step) { return step.status !== 'done'; });
      var start = new Date();
      start.setHours(0, 0, 0, 0);
      var overdue = openSteps.filter(function (step) {
        if (!step.due_at) return false;
        var due = new Date(step.due_at);
        due.setHours(0, 0, 0, 0);
        return !Number.isNaN(due.getTime()) && due < start;
      }).length;
      return '<div class="client-desk-summary-strip is-four-column" aria-label="Workspace summary"><a href="#portal-projects" data-portal-page="projects"><span>Active Projects</span><strong>' + active + '</strong></a><a href="#portal-tasks" data-portal-page="tasks" data-task-status="in_review"><span>Tasks in Review</span><strong>' + approvals + '</strong></a><a href="#portal-tasks" data-portal-page="tasks" data-task-assignee="unassigned"><span>Unassigned Tasks</span><strong>' + openSteps.filter(function (step) { return !step.owner_id; }).length + '</strong></a><a href="#portal-tasks" data-portal-page="tasks" data-task-due="overdue"><span>Overdue Tasks</span><strong>' + overdue + '</strong></a></div>';
    }
    var invoices = (relatedData.invoices || []).filter(function (invoice) { return ['sent', 'overdue'].indexOf(invoice.status) !== -1; }).length;
    var tasks = (relatedData.steps || []).filter(function (step) { return step.owner_id === activeProfile.id && step.status !== 'done'; }).length;
    var reviewLabel = activeProfile.role === 'freelancer' ? 'Tasks in Review' : 'Deliverables to Review';
    var thirdLabel = activeProfile.role === 'freelancer' ? 'Active Tasks' : 'Open Invoices';
    var thirdCount = activeProfile.role === 'freelancer' ? tasks : invoices;
    var projectPage = activeProfile.role === 'freelancer' ? 'tasks' : 'projects';
    var lastPage = activeProfile.role === 'freelancer' ? 'tasks' : activeProfile.role === 'owner' ? 'finance' : 'billing';
    return '<div class="client-desk-summary-strip" aria-label="Workspace summary"><a href="#portal-' + projectPage + '" data-portal-page="' + projectPage + '"><span>Active Projects</span><strong>' + active + '</strong></a><a href="#portal-' + projectPage + '" data-portal-page="' + projectPage + '"><span>' + reviewLabel + '</span><strong>' + approvals + '</strong></a><a href="#portal-' + lastPage + '" data-portal-page="' + lastPage + '"><span>' + thirdLabel + '</span><strong>' + thirdCount + '</strong></a></div>';
  }

  function money(amount, currency) {
    return new Intl.NumberFormat('en-ZA', { style: 'currency', currency: currency || 'ZAR', maximumFractionDigits: 2 }).format((amount || 0) / 100);
  }

  function dateLabel(value) {
    if (!value) return 'Not scheduled';
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Not scheduled' : new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium' }).format(date);
  }

  function dateTimeLabel(value) {
    if (!value) return 'Not scheduled';
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Not scheduled' : new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function setStatus(message, isError, target) {
    var status = target && target.querySelector('[data-portal-status]') || portalRoot && portalRoot.querySelector('[data-portal-status]');
    if (!status) return;
    status.textContent = message || '';
    status.setAttribute('role', isError ? 'alert' : 'status');
    status.classList.toggle('is-error', Boolean(isError));
  }

  function portalIcon(name) {
    var icons = {
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      projects: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4V2m8 2V2M3 9h18"/>',
      messages: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11h8m-8 4h5"/>',
      services: '<path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L21 8H6"/><circle cx="10" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>',
      files: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/>',
      billing: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
      support: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.5 1.5c-1.2 1.2-2.1 1.5-2.1 3m0 3h.01"/>',
      tasks: '<path d="m4 7 2 2 4-4M4 17l2 2 4-4"/><path d="M12 7h8m-8 10h8"/>',
      team: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8-7a4 4 0 0 1 0 8m4 9v-2a4 4 0 0 0-3-3.9"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
      finance: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-4 4"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
      lock: '<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.5 1.5c-1.2 1.2-2 1.5-2 3m0 3h.01"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
      moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
    };
    return '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || icons.home) + '</svg>';
  }

  function portalNavigation(profile) {
    if (!profile || profile.role === 'deleted') return [];
    if (profile.role === 'owner') return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'Projects', icon: 'projects', page: 'projects', mobilePrimary: true },
      { label: 'Task Queue', icon: 'tasks', page: 'tasks', mobileGroup: 'Work', mobileDescription: 'Track tasks, owners, and deadlines.' },
      { label: 'Clients', icon: 'team', page: 'clients', mobileGroup: 'People', mobileDescription: 'View client accounts and project access.' },
      { label: 'Team Management', icon: 'team', page: 'team', mobileGroup: 'People', mobileDescription: 'Manage staff accounts and assignments.' },
      { label: 'Documents', icon: 'files', page: 'documents', mobileGroup: 'People', mobileDescription: 'Review private Staff documents and project files.' },
      { label: 'Team Communication', icon: 'messages', page: 'communication', mobilePrimary: true },
      { label: 'Announcements', icon: 'bell', page: 'announcements', mobileGroup: 'People', mobileDescription: 'Publish updates for portal users.' },
      { label: 'Calendar', icon: 'calendar', page: 'calendar', mobileGroup: 'Work', mobileDescription: 'See upcoming work and deadlines.' },
      { label: 'Analytics & Reports', icon: 'finance', page: 'analytics', mobileGroup: 'Business', mobileDescription: 'Review pipeline and performance.' },
      { label: 'Finance', icon: 'finance', page: 'finance', mobileGroup: 'Business', mobileDescription: 'Manage invoices and billing.' },
      { label: 'Settings', icon: 'settings', page: 'settings', mobileGroup: 'Workspace', mobileDescription: 'Adjust workspace preferences.' },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'Account', mobileDescription: 'Edit your name, bio, and profile photo.' }
    ];
    if (profile.role === 'freelancer') return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'My Tasks', icon: 'tasks', page: 'tasks', mobilePrimary: true },
      { label: 'Performance', icon: 'finance', page: 'performance', mobileGroup: 'My workspace', mobileDescription: 'Review progress and completed work.' },
      { label: 'Documents', icon: 'files', page: 'documents', mobileGroup: 'My workspace', mobileDescription: 'Open files shared on assigned projects.' },
      { label: 'Team Communication', icon: 'messages', page: 'communication', mobilePrimary: true },
      { label: 'Calendar', icon: 'calendar', page: 'calendar', mobilePrimary: true },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'My workspace', mobileDescription: 'Edit your name, bio, and profile photo.' }
    ];
    if (profile.role === 'student') return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'Learn', icon: 'projects', page: 'course', mobilePrimary: true },
      { label: 'Practice', icon: 'tasks', page: 'practice', mobilePrimary: true },
      { label: 'Protocol Lab', icon: 'services', page: 'explorer', mobileGroup: 'Study tools', mobileDescription: 'Visualize how network protocols exchange data.' },
      { label: 'Resources', icon: 'files', page: 'resources', mobileGroup: 'Study tools', mobileDescription: 'Notes, labs, flashcards, and references.' },
      { label: 'Progress', icon: 'finance', page: 'progress', mobileGroup: 'Study tools', mobileDescription: 'Track readiness and completed lessons.' },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'Account', mobileDescription: 'Edit your name, bio, and profile photo.' }
    ];
    return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'Services', icon: 'services', page: 'services', mobilePrimary: true },
      { label: 'Projects', icon: 'projects', page: 'projects', mobilePrimary: true },
      { label: 'Documents', icon: 'files', page: 'documents', mobileGroup: 'Your project', mobileDescription: 'Open shared files and deliverables.' },
      { label: 'Messages', icon: 'messages', page: 'messages', mobilePrimary: true },
      { label: 'Invoices & Payments', icon: 'billing', page: 'billing', mobileGroup: 'Your project', mobileDescription: 'Review quotes, invoices, and payment status.' },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'Account', mobileDescription: 'Edit your name, bio, and profile photo.' },
      { label: 'Support', icon: 'support', href: '#/contact', mobileGroup: 'Get help', mobileDescription: 'Contact FixerCtrl about your project.' }
    ];
  }

  function renderPortalNavItem(item, includeDescription) {
    var primaryClass = item.mobilePrimary ? ' is-mobile-primary' : '';
    if (item.disabled) return '<span class="client-desk-nav-link is-disabled' + primaryClass + '" aria-label="' + escapeHtml(item.label + ', available in a future update') + '" aria-disabled="true" title="Available in a future update">' + portalIcon(item.icon) + '<span>' + escapeHtml(item.label) + '<small>Available in a future update</small></span></span>';
    var attributes = item.href ? 'href="' + item.href + '"' : item.page
      ? 'href="#portal-' + escapeHtml(item.page) + '" data-portal-page="' + escapeHtml(item.page) + '"'
      : 'href="#' + escapeHtml(item.target) + '" data-portal-nav data-target="' + escapeHtml(item.target) + '"';
    var current = item.page === currentPortalPage ? ' aria-current="page"' : '';
    var description = includeDescription && item.mobileDescription
      ? '<small class="client-desk-nav-description">' + escapeHtml(item.mobileDescription) + '</small>'
      : '';
    var agreementBadge = item.page === 'documents' && activeProfile && activeProfile.role === 'freelancer' && hasPendingStaffAgreementSignature()
      ? '<small class="client-desk-nav-badge">Action needed</small>'
      : '';
    var accessibleLabel = agreementBadge ? item.label + ', Staff agreement awaiting signature' : item.label;
    return '<a class="client-desk-nav-link' + primaryClass + '" aria-label="' + escapeHtml(accessibleLabel) + '" title="' + escapeHtml(accessibleLabel) + '" ' + attributes + current + '>' + portalIcon(item.icon) + '<span>' + escapeHtml(item.label) + agreementBadge + '</span>' + description + '</a>';
  }

  function renderNavigationLinks(navigation) {
    return navigation.map(function (item) { return renderPortalNavItem(item); }).join('');
  }

  function renderTeamChatAvatar(profile, fallback) {
    var label = profile && (profile.display_name || profile.email) ? initials(profile) : fallback || 'FC';
    var photo = profile && profile.profile_photo_path
      ? '<img class="client-desk-chat-avatar-photo" data-team-chat-avatar data-photo-path="' + escapeHtml(profile.profile_photo_path) + '" alt="" hidden>'
      : '';
    return '<span class="client-desk-chat-avatar" aria-hidden="true">' + photo + '<span>' + escapeHtml(label) + '</span></span>';
  }

  function loadPortalAvatars() {
    var photoRequests = Object.create(null);
    Array.prototype.forEach.call(portalRoot.querySelectorAll('[data-team-chat-avatar]'), function (image) {
      var path = image.dataset.photoPath;
      if (!photoRequests[path]) photoRequests[path] = client.storage.from('client-profile-photos').createSignedUrl(path, 3600);
      loadProfilePhoto(path, image, image.nextElementSibling, photoRequests[path]);
    });
  }

  function renderTeamCommunication() {
    if (activeProfile.role !== 'owner' && activeProfile.role !== 'freelancer') return '';
    var directory = relatedData.teamDirectory || [];
    var conversation = selectedTeamConversation;
    if (conversation !== 'group' && !directory.some(function (person) { return person.id === conversation; })) conversation = 'group';
    var person = directory.find(function (entry) { return entry.id === conversation; });
    var allMessages = relatedData.teamMessages || [];
    var messages = allMessages.filter(function (message) {
      if (conversation === 'group') return !message.recipient_id;
      return (message.author_id === activeProfile.id && message.recipient_id === conversation)
        || (message.author_id === conversation && message.recipient_id === activeProfile.id);
    });
    var chatItems = '';
    if (messages.length) {
      var previousDay = '';
      chatItems = messages.map(function (message) {
        var day = new Date(message.created_at).toLocaleDateString('en-ZA');
        var separator = day === previousDay ? '' : '<li class="client-desk-chat-date"><span>' + escapeHtml(dateLabel(message.created_at)) + '</span></li>';
        previousDay = day;
        var own = message.author_id === activeProfile.id;
        var messageAuthor = own ? activeProfile : directory.find(function (entry) { return entry.id === message.author_id; });
        if (!messageAuthor) messageAuthor = { display_name: message.author_display_name };
        var attachments = (relatedData.teamAttachments || []).filter(function (attachment) { return attachment.message_id === message.id; });
        var attachmentMarkup = attachments.map(function (attachment) {
          var preview = attachment.content_type && attachment.content_type.indexOf('image/') === 0 && attachment.signed_url
            ? '<img src="' + escapeHtml(attachment.signed_url) + '" alt="' + escapeHtml(attachment.file_name) + '" loading="lazy">'
            : '';
          return '<a class="client-desk-chat-attachment" href="' + escapeHtml(attachment.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + preview + '<span>' + escapeHtml(attachment.file_name) + '</span></a><small class="client-desk-attachment-expiry">Available until ' + escapeHtml(dateLabel(attachment.expires_at)) + '</small>';
        }).join('');
        return separator + '<li class="client-desk-chat-message' + (own ? ' is-own' : '') + '" id="teamMessage-' + escapeHtml(message.id) + '">' + renderTeamChatAvatar(messageAuthor, 'TM') + '<div class="client-desk-chat-bubble"><div class="client-desk-chat-meta"><strong>' + escapeHtml(own ? 'You' : message.author_display_name || 'Team member') + '</strong><time datetime="' + escapeHtml(message.created_at) + '">' + escapeHtml(new Intl.DateTimeFormat('en-ZA', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(message.created_at))) + '</time></div>' + (message.body ? '<p>' + escapeHtml(message.body) + '</p>' : '') + (attachmentMarkup ? '<div class="client-desk-chat-attachments">' + attachmentMarkup + '</div>' : '') + '</div></li>';
      }).join('');
    } else {
      chatItems = '<li class="client-desk-chat-empty">No messages here yet. Start the conversation with a clear update or question.</li>';
    }
    var conversationRows = [{
      id: 'group',
      name: 'General',
      description: 'Staff group',
      avatar: renderTeamChatAvatar(null, 'FC'),
      isGroup: true
    }].concat(directory.map(function (entry) {
      return { id: entry.id, name: entry.display_name || entry.email, description: 'Direct message', avatar: renderTeamChatAvatar(entry, 'FC'), isGroup: false };
    }));
    var visibleConversations = conversationRows.filter(function (entry) {
      var matchesTab = selectedTeamChatTab === 'all'
        || (selectedTeamChatTab === 'groups' && entry.isGroup)
        || (selectedTeamChatTab === 'direct' && !entry.isGroup);
      var query = teamChatSearch.trim().toLowerCase();
      return matchesTab && (!query || entry.name.toLowerCase().indexOf(query) !== -1);
    });
    var conversations = visibleConversations.map(function (entry) {
      var thread = allMessages.filter(function (message) {
        if (entry.isGroup) return !message.recipient_id;
        return (message.author_id === activeProfile.id && message.recipient_id === entry.id)
          || (message.author_id === entry.id && message.recipient_id === activeProfile.id);
      });
      var latest = thread[thread.length - 1];
      var preview = latest ? (latest.body || 'Attachment') : entry.description;
      return '<button type="button" class="client-desk-conversation' + (entry.id === conversation ? ' is-selected' : '') + '" data-action="select-conversation" data-conversation="' + escapeHtml(entry.id) + '" aria-current="' + (entry.id === conversation ? 'true' : 'false') + '">' + entry.avatar + '<span><strong>' + escapeHtml(entry.name) + '</strong><small>' + escapeHtml(preview) + '</small></span><time>' + (latest ? escapeHtml(new Intl.DateTimeFormat('en-ZA', { timeStyle: 'short' }).format(new Date(latest.created_at))) : '') + '</time></button>';
    }).join('') + '<p class="client-desk-chat-empty" data-team-chat-empty' + (visibleConversations.length ? ' hidden' : '') + '>No conversations match your search.</p>';
    var mentionPicker = conversation === 'group' && directory.length
      ? '<div class="client-desk-mention-picker"><label class="client-desk-label" for="teamMentionSelect">Tag a teammate</label><div><select id="teamMentionSelect" data-mention-select><option value="">Select a teammate</option>' + directory.map(function (entry) {
        return '<option value="' + escapeHtml(entry.id) + '">' + escapeHtml(entry.display_name) + '</option>';
      }).join('') + '</select><button class="btn ghost" type="button" data-action="insert-mention">Insert @ mention</button></div><div class="client-desk-mention-tags" data-mention-tags></div></div>'
      : '';
    var title = person ? person.display_name || person.email : 'General';
    var draft = pendingTeamMessageDraft;
    pendingTeamMessageDraft = '';
    return '<section class="client-desk-team-communication" id="clientDeskTeamCommunication" data-portal-section="teamCommunication"><div class="client-desk-chat-layout' + (teamChatMobileOpen ? ' is-mobile-open' : '') + '"><aside class="client-desk-chat-sidebar"><div class="client-desk-chat-list-heading"><h2>Messages</h2><button class="btn ghost" type="button" data-action="new-chat">New Chat</button></div><label class="client-desk-chat-search"><span class="sr-only">Search conversations</span><input type="search" data-team-chat-search value="' + escapeHtml(teamChatSearch) + '" placeholder="Search conversations"></label><div class="client-desk-chat-filters" role="group" aria-label="Filter conversations">' + ['all', 'groups', 'direct'].map(function (tab) { return '<button type="button" data-action="chat-filter" data-filter="' + tab + '" aria-pressed="' + (selectedTeamChatTab === tab) + '">' + (tab === 'all' ? 'All' : tab === 'groups' ? 'Groups' : 'Direct') + '</button>'; }).join('') + '</div><div class="client-desk-chat-conversations">' + conversations + '</div></aside><div class="client-desk-chat-main"><header><button class="client-desk-chat-back" type="button" data-action="chat-back" aria-label="Back to conversations">←</button>' + renderTeamChatAvatar(person, 'FC') + '<div><h2>' + escapeHtml(title) + '</h2><p>' + (person ? 'Direct message' : 'Staff group conversation') + '</p></div></header><ol class="client-desk-team-message-list" aria-live="polite">' + chatItems + '</ol><form class="client-desk-message-form client-desk-chat-compose" data-action="team-message" data-recipient="' + (person ? escapeHtml(person.id) : '') + '"><div class="client-desk-chat-compose-row"><textarea id="teamMessage" name="body" maxlength="4000" placeholder="Write a message..." rows="1">' + escapeHtml(draft) + '</textarea><button class="btn" type="submit">Send</button></div><details class="client-desk-chat-more"><summary>Attach file or mention</summary>' + mentionPicker + '<label class="client-desk-label" for="teamAttachment">Attachment (removed after 30 days)</label><input id="teamAttachment" name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><p class="client-desk-footnote">Only tagged teammates receive a group-message notification.</p></details><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></div></div></section>';
  }

  function portalPageTitle(page) {
    var labels = {
      dashboard: 'Dashboard',
      projects: activeProfile.role === 'freelancer' ? 'My Tasks' : 'Projects',
      course: 'Network+ Course',
      explorer: 'Protocol Lab',
      practice: 'Practice Exams',
      resources: 'Study Resources',
      progress: 'Study Progress',
      services: 'Choose Services',
      tasks: activeProfile.role === 'owner' ? 'Task Queue' : 'My Tasks',
      clients: 'Clients',
      team: 'Team Management',
      communication: 'Team Communication',
      announcements: 'Announcements',
      calendar: 'Calendar',
      finance: 'Finance',
      analytics: 'Analytics & Reports',
      performance: 'Performance',
      settings: 'Settings',
      documents: 'Documents',
      messages: 'Messages',
      billing: 'Invoices & Payments',
      profile: 'Profile'
    };
    return labels[page] || 'Dashboard';
  }

  function portalPageAllowed(page, role) {
    var allowed = {
      owner: ['dashboard', 'projects', 'tasks', 'clients', 'team', 'documents', 'communication', 'announcements', 'calendar', 'analytics', 'finance', 'settings', 'profile'],
      freelancer: ['dashboard', 'tasks', 'performance', 'documents', 'communication', 'calendar', 'profile'],
      customer: ['dashboard', 'services', 'projects', 'documents', 'messages', 'billing', 'profile'],
      student: ['dashboard', 'course', 'explorer', 'practice', 'resources', 'progress', 'profile']
    };
    return Boolean(allowed[role] && allowed[role].indexOf(page) !== -1);
  }

  function portalRoleLabel(role) {
    return role === 'freelancer' ? 'Staff' : role === 'student' ? 'Student' : 'Client';
  }

  function portalRoleName(role) {
    return portalRoleLabel(role) + ' Portal';
  }

  function portalMembershipRoles(profileId) {
    return (relatedData.portalMemberships || []).filter(function (membership) {
      return membership.profile_id === profileId;
    }).map(function (membership) {
      return membership.portal_role;
    });
  }

  function renderPortalSwitcher(profile) {
    if (!profile || !profile.portal_access || profile.role === 'owner') return '';
    var roles = portalMembershipRoles(profile.id).filter(function (role, index, list) {
      return ['customer', 'freelancer', 'student'].indexOf(role) !== -1 && list.indexOf(role) === index;
    });
    var alternatives = roles.filter(function (role) { return role !== profile.role; });
    if (!alternatives.length) return '';
    return '<div class="client-desk-portal-switcher"><p>Switch workspace</p>' + alternatives.map(function (role) {
      return '<button type="button" data-action="switch-portal" data-portal-role="' + escapeHtml(role) + '">' + portalIcon('home') + 'Switch to ' + escapeHtml(portalRoleName(role)) + '</button>';
    }).join('') + '</div>';
  }

  function calendarDateKey(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  function calendarDateFromKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!match) return null;
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return calendarDateKey(date) === key ? date : null;
  }

  function renderCalendarTaskCreator() {
    if (activeProfile.role !== 'owner') return '';
    var stages = relatedData.stages || [];
    var stageOptions = stages.map(function (stage) {
      var project = projectCache.find(function (item) { return item.id === stage.project_id; });
      return '<option value="' + escapeHtml(stage.id) + '">' + escapeHtml((project ? project.title : 'Project') + ' / ' + stage.title) + '</option>';
    }).join('');
    var date = calendarSelectedDay || calendarDateKey(new Date());
    return '<details class="client-desk-calendar-create"><summary>Add a project task</summary>' +
      (stageOptions
        ? '<form class="client-desk-calendar-create-form" data-action="calendar-create-task"><p class="client-desk-footnote">These internal tasks are visible to management and the assigned staff member. Clients continue to see project milestones and status.</p><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="calendarTaskStage">Project and workflow stage</label><select id="calendarTaskStage" name="stage_id" data-calendar-task-stage required>' + stageOptions + '</select></div><div class="field"><label class="client-desk-label" for="calendarTaskAssignee">Assign to staff member</label><select id="calendarTaskAssignee" name="owner_id" data-calendar-task-assignee><option value="">Unassigned</option></select></div><div class="field"><label class="client-desk-label" for="calendarTaskDue">Due date</label><input id="calendarTaskDue" name="due_date" type="date" value="' + escapeHtml(date) + '" required></div></div><label class="client-desk-label" for="calendarTaskTitle">Task title</label><input id="calendarTaskTitle" name="title" maxlength="240" required><label class="client-desk-label" for="calendarTaskDescription">Task details</label><textarea id="calendarTaskDescription" name="description" maxlength="2000" rows="3" placeholder="Describe the expected result, handoff, and anything the remote teammate needs to know." required></textarea><button class="btn" type="submit">Add task to calendar</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>'
        : '<p class="client-desk-footnote">No project workflow stages are available yet. Create or refresh a project workflow before adding tasks.</p>') +
      '</details>';
  }

  function updateCalendarTaskAssignees(form) {
    if (!form) return;
    var stageSelect = form.querySelector('[data-calendar-task-stage]');
    var assigneeSelect = form.querySelector('[data-calendar-task-assignee]');
    var stage = stageSelect && (relatedData.stages || []).find(function (item) { return item.id === stageSelect.value; });
    if (!assigneeSelect) return;
    var previousAssignee = assigneeSelect.value;
    var projectTeamIds = stage
      ? (relatedData.teamAssignments || []).filter(function (assignment) {
        return assignment.project_id === stage.project_id;
      }).map(function (assignment) { return assignment.user_id; })
      : [];
    var assignees = (relatedData.freelancers || []).filter(function (profile) {
      return profile.portal_access && projectTeamIds.indexOf(profile.id) !== -1;
    });
    assigneeSelect.innerHTML = '<option value="">Unassigned</option>' + assignees.map(function (profile) {
      return '<option value="' + escapeHtml(profile.id) + '">' + escapeHtml(profile.display_name || profile.email) + '</option>';
    }).join('');
    if (assignees.some(function (profile) { return profile.id === previousAssignee; })) assigneeSelect.value = previousAssignee;
  }

  function calendarTaskRecords() {
    var peopleById = Object.create(null);
    (relatedData.profiles || []).forEach(function (profile) { peopleById[profile.id] = profile; });
    (relatedData.freelancers || []).forEach(function (profile) { peopleById[profile.id] = profile; });
    return (relatedData.steps || []).filter(function (step) {
      return Boolean(step.due_at) && (activeProfile.role === 'owner' || step.owner_id === activeProfile.id);
    }).map(function (step) {
      var dueAt = new Date(step.due_at);
      var dueDate = Number.isNaN(dueAt.getTime()) ? '' : calendarDateKey(dueAt);
      var project = projectCache.find(function (item) { return item.id === step.project_id; });
      var owner = step.owner_id === activeProfile.id ? 'You'
        : step.owner_display_name || (peopleById[step.owner_id] && (peopleById[step.owner_id].display_name || peopleById[step.owner_id].email))
          || (step.owner_id ? 'Assigned team member' : 'Unassigned');
      return { step: step, project: project, dueDate: dueDate, owner: owner };
    }).filter(function (record) {
      return Boolean(calendarDateFromKey(record.dueDate));
    }).sort(function (left, right) {
      return left.dueDate.localeCompare(right.dueDate) || left.step.title.localeCompare(right.step.title);
    });
  }

  function calendarRecordMatches(record, query) {
    if (!query) return true;
    var step = record.step;
    var project = record.project;
    var searchable = [
      step.title, step.description, step.status, stepStatusLabel(step.status), record.owner,
      record.dueDate, dateLabel(step.due_at), project && project.title, project && project.reference,
      project && project.next_action
    ].join(' ').toLowerCase();
    return searchable.indexOf(query) !== -1;
  }

  function renderCalendarTaskAssignment(record) {
    if (activeProfile.role !== 'owner' || !record.step.is_internal) return '';
    var projectTeamIds = (relatedData.teamAssignments || []).filter(function (assignment) {
      return assignment.project_id === record.step.project_id;
    }).map(function (assignment) { return assignment.user_id; });
    var assignees = (relatedData.freelancers || []).filter(function (profile) {
      return profile.portal_access && projectTeamIds.indexOf(profile.id) !== -1;
    });
    var options = '<option value="">Unassigned</option>' + assignees.map(function (profile) {
      return '<option value="' + escapeHtml(profile.id) + '"' + (profile.id === record.step.owner_id ? ' selected' : '') + '>' + escapeHtml(profile.display_name || profile.email) + '</option>';
    }).join('');
    if (record.step.owner_id && !assignees.some(function (profile) { return profile.id === record.step.owner_id; })) {
      options = '<option value="__reassignment_required__" selected>Reassignment needed · ' + escapeHtml(record.step.owner_display_name || 'former assignee') + '</option>' + options;
    }
    return '<details class="client-desk-calendar-task-edit"><summary>Change assignment or due date</summary><form data-action="calendar-task-assignment" data-step="' + escapeHtml(record.step.id) + '"><label class="client-desk-label" for="calendar-assignee-' + escapeHtml(record.step.id) + '">Assigned staff</label><select id="calendar-assignee-' + escapeHtml(record.step.id) + '" name="owner_id">' + options + '</select><label class="client-desk-label" for="calendar-due-' + escapeHtml(record.step.id) + '">Due date</label><input id="calendar-due-' + escapeHtml(record.step.id) + '" name="due_date" type="date" value="' + escapeHtml(record.dueDate) + '" required><button class="btn ghost" type="submit">Save changes</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></details>';
  }

  function renderCalendarTask(record) {
    var step = record.step;
    var project = record.project;
    var dueDay = calendarDateFromKey(record.dueDate);
    var today = calendarDateFromKey(calendarDateKey(new Date()));
    var overdue = step.status !== 'done' && dueDay < today;
    var projectPage = activeProfile.role === 'freelancer' ? 'tasks' : 'projects';
    var projectName = project ? project.title : 'Project unavailable';
    var statusControl = activeProfile.role === 'owner' || (activeProfile.role === 'freelancer' && step.status !== 'done')
      ? '<label class="client-desk-calendar-task-status"><span>Update status</span><select data-action="step-status" data-step="' + escapeHtml(step.id) + '" data-current-status="' + escapeHtml(step.status) + '" aria-label="Update status for ' + escapeHtml(step.title) + '">' + stepStatuses.filter(function (entry) {
        return activeProfile.role === 'owner' || entry[0] !== 'done';
      }).map(function (entry) {
        return '<option value="' + entry[0] + '"' + (entry[0] === step.status ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
      }).join('') + '</select></label>'
      : '';
    var taskLink = step.is_internal
      ? '<a class="btn ghost" href="#portal-tasks" data-portal-page="tasks">Open task queue</a>'
      : '<a class="btn ghost" href="#portal-' + projectPage + '" data-portal-page="' + projectPage + '" data-open-project="' + escapeHtml(step.project_id) + '" data-open-section="deliverables" data-open-step="' + escapeHtml(step.id) + '">Open task details</a>';
    return '<article class="client-desk-calendar-task' + (overdue ? ' is-overdue' : '') + '"><div class="client-desk-calendar-task-heading"><span class="client-desk-status" data-status="' + escapeHtml(step.status) + '">' + escapeHtml(stepStatusLabel(step.status)) + '</span>' + (step.is_internal ? '<span class="client-desk-calendar-task-type">Internal team task</span>' : '') + '<time datetime="' + escapeHtml(step.due_at) + '">' + (overdue ? 'Overdue · ' : 'Due · ') + escapeHtml(dateLabel(step.due_at)) + '</time></div><h4>' + escapeHtml(step.title) + '</h4><p><strong>Project:</strong> ' + escapeHtml(projectName) + (project && project.reference ? ' · ' + escapeHtml(project.reference) : '') + '</p><p><strong>Assigned:</strong> ' + escapeHtml(record.owner) + '</p>' + (project && project.next_action ? '<p><strong>Next project action:</strong> ' + escapeHtml(project.next_action) + '</p>' : '') + (step.description ? '<p>' + escapeHtml(step.description) + '</p>' : '') + '<div class="client-desk-calendar-task-actions">' + taskLink + statusControl + '</div>' + renderCalendarTaskAssignment(record) + '</article>';
  }

  function renderCalendar() {
    var firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    var gridStart = new Date(firstDay);
    gridStart.setDate(firstDay.getDate() - firstDay.getDay());
    var lastDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
    var gridEnd = new Date(lastDay);
    gridEnd.setDate(lastDay.getDate() + (6 - lastDay.getDay()));
    var todayKey = calendarDateKey(new Date());
    var selectedKey = calendarSelectedDay || todayKey;
    var query = calendarQuery.trim().toLowerCase();
    var records = calendarTaskRecords();
    var visibleRecords = records.filter(function (record) { return calendarRecordMatches(record, query); });
    var monthRecords = records.filter(function (record) { return record.dueDate.slice(0, 7) === calendarDateKey(firstDay).slice(0, 7); });
    var openTasks = records.filter(function (record) { return record.step.status !== 'done'; });
    var today = calendarDateFromKey(todayKey);
    var weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    var overdueCount = openTasks.filter(function (record) { return calendarDateFromKey(record.dueDate) < today; }).length;
    var todayCount = openTasks.filter(function (record) { return record.dueDate === todayKey; }).length;
    var weekCount = openTasks.filter(function (record) {
      var due = calendarDateFromKey(record.dueDate);
      return due >= today && due < weekEnd;
    }).length;
    var days = [];
    for (var day = new Date(gridStart); day <= gridEnd; day.setDate(day.getDate() + 1)) {
      var date = new Date(day);
      var key = calendarDateKey(date);
      var due = visibleRecords.filter(function (record) { return record.dueDate === key; });
      var openDueCount = due.filter(function (record) { return record.step.status !== 'done'; }).length;
      var cells = due.slice(0, 2).map(function (record) {
        if (record.step.is_internal) {
          return '<span class="client-desk-calendar-task-chip is-internal" title="' + escapeHtml(record.step.title) + '">' + escapeHtml(record.step.title) + '</span>';
        }
        var projectPage = activeProfile.role === 'freelancer' ? 'tasks' : 'projects';
        return '<a href="#portal-' + projectPage + '" data-portal-page="' + projectPage + '" data-open-project="' + escapeHtml(record.step.project_id) + '" data-open-section="deliverables" data-open-step="' + escapeHtml(record.step.id) + '" title="' + escapeHtml(record.step.title) + '">' + escapeHtml(record.step.title) + '</a>';
      }).join('');
      if (due.length > 2) cells += '<small>+' + (due.length - 2) + ' more</small>';
      days.push('<div class="client-desk-calendar-day' + (date.getMonth() === calendarMonth.getMonth() ? '' : ' is-outside') + (key === todayKey ? ' is-today' : '') + (key === selectedKey ? ' is-selected' : '') + '" role="gridcell"><button class="client-desk-calendar-date" type="button" data-action="calendar-day" data-date="' + key + '" aria-pressed="' + (key === selectedKey) + '"' + (key === todayKey ? ' aria-current="date"' : '') + '><strong>' + date.getDate() + '</strong><span>' + due.length + ' scheduled' + (openDueCount ? ' · ' + openDueCount + ' open' : '') + '</span></button>' + cells + '</div>');
    }
    var selectedDate = calendarDateFromKey(selectedKey);
    var selectedTasks = visibleRecords.filter(function (record) { return record.dueDate === selectedKey; });
    var searchMarkup = query
      ? '<section class="client-desk-calendar-search-results" aria-live="polite"><div class="client-desk-section-head"><h3>Search results</h3><span>' + visibleRecords.length + ' matching task' + (visibleRecords.length === 1 ? '' : 's') + '</span></div>' + (visibleRecords.length ? '<div class="client-desk-calendar-task-list">' + visibleRecords.slice(0, 30).map(renderCalendarTask).join('') + '</div>' + (visibleRecords.length > 30 ? '<p class="client-desk-footnote">Showing the first 30 matches. Refine your search to narrow the results.</p>' : '') : '<p class="client-desk-empty">No scheduled tasks match that search.</p>') + '</section>'
      : '';
    var monthLabel = new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric' }).format(calendarMonth);
    return '<section class="client-desk-calendar">' + renderCalendarTaskCreator() +
      '<div class="client-desk-calendar-summary" aria-label="Task workload"><div><span>Overdue</span><strong>' + overdueCount + '</strong></div><div><span>Due today</span><strong>' + todayCount + '</strong></div><div><span>Next 7 days</span><strong>' + weekCount + '</strong></div><div><span>This month</span><strong>' + monthRecords.length + '</strong></div></div>' +
      '<div class="client-desk-calendar-heading"><button class="btn ghost" type="button" data-action="calendar-prev" aria-label="Previous month">‹</button><h2>' + escapeHtml(monthLabel) + '</h2><button class="btn ghost" type="button" data-action="calendar-next" aria-label="Next month">›</button><button class="btn ghost" type="button" data-action="calendar-today">Today</button></div>' +
      '<div class="client-desk-calendar-grid" role="grid" aria-label="Due dates for ' + escapeHtml(monthLabel) + '">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (name) { return '<div class="client-desk-calendar-weekday" role="columnheader">' + name + '</div>'; }).join('') + days.join('') + '</div>' +
      '<p class="client-desk-footnote">' + (activeProfile.role === 'owner' ? 'Scheduled project tasks across the team.' : 'Your assigned project tasks.') + ' Choose a date to review work and update task status.</p>' +
      '<section class="client-desk-calendar-agenda" aria-live="polite"><div class="client-desk-section-head"><div><p class="client-desk-kicker">Daily workflow</p><h3>' + (selectedDate ? escapeHtml(new Intl.DateTimeFormat('en-ZA', { dateStyle: 'full' }).format(selectedDate)) : 'Selected day') + '</h3></div><span>' + selectedTasks.length + ' task' + (selectedTasks.length === 1 ? '' : 's') + '</span></div>' +
      (selectedTasks.length ? '<div class="client-desk-calendar-task-list">' + selectedTasks.map(renderCalendarTask).join('') + '</div>' : '<p class="client-desk-empty">No scheduled tasks for this day' + (query ? ' matching your search' : '') + '.</p>') + '</section>' + searchMarkup + '</section>';
  }

  function renderMobileNavigation(navigation) {
    return '<details class="client-desk-mobile-menu"><summary class="client-desk-mobile-menu-toggle" aria-label="Toggle portal menu"><svg class="bars" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><svg class="x" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></summary><nav class="client-desk-mobile-menu-panel" aria-label="Portal sections">' + navigation.map(function (item) { return renderPortalNavItem(item); }).join('') + '</nav></details>';
  }

  function initials(profile) {
    var words = String(profile && (profile.display_name || profile.email) || 'FC').trim().split(/[\s@._-]+/).filter(Boolean);
    return words.slice(0, 2).map(function (word) { return word.charAt(0).toUpperCase(); }).join('') || 'FC';
  }

  function notificationEvents() {
    var events = (relatedData.events || []).slice();
    if (activeProfile && (activeProfile.role === 'owner' || activeProfile.role === 'freelancer')) {
      var todayKey = calendarDateKey(new Date());
      calendarTaskRecords().forEach(function (record) {
        if (record.step.status === 'done' || record.dueDate > todayKey) return;
        var overdue = record.dueDate < todayKey;
        events.push({
          id: 'task-reminder:' + record.step.id + ':' + record.dueDate,
          event_kind: 'task_reminder',
          project_id: record.step.project_id,
          task_id: record.step.id,
          due_date: record.dueDate,
          title: overdue ? 'Task overdue' : 'Task due today',
          description: record.step.title,
          created_at: new Date().toISOString()
        });
      });
    }
    (relatedData.teamMentions || []).forEach(function (mention) {
      events.push({
        id: mention.id,
        event_kind: 'team_mention',
        message_id: mention.message_id,
        title: 'Mentioned by ' + mention.author_display_name,
        description: mention.message_preview,
        created_at: mention.created_at,
        read_at: mention.read_at
      });
    });
    (relatedData.announcements || []).forEach(function (announcement) {
      if (!announcement.is_published
        || ['portal', 'both'].indexOf(announcement.audience) === -1
        || new Date(announcement.published_at).getTime() > Date.now()
        || (announcement.expires_at && new Date(announcement.expires_at).getTime() <= Date.now())) return;
      events.push({
        id: 'announcement:' + announcement.id,
        event_kind: 'announcement',
        title: announcement.title,
        description: announcement.body,
        href: announcement.href,
        link_label: announcement.link_label,
        created_at: announcement.published_at
      });
    });
    return events.sort(function (left, right) {
      return new Date(right.created_at) - new Date(left.created_at);
    });
  }

  function clientEventTitle(event) {
    var labels = {
      'Deliverable approved': 'Your deliverable was approved',
      'Changes requested': 'A revision was requested',
      'Ready for review': 'A deliverable is ready for your review',
      'Step completed': 'Project work completed',
      'Project step updated': 'Project progress updated',
      'Project step reassigned': 'Your project team was updated',
      'Project step schedule updated': 'Your project schedule was updated',
      'Review feedback added': 'Feedback was updated',
      'Status updated': 'Project status updated',
      'Next step updated': 'Project progress updated',
      'Customer item completed': 'Your requested information was received',
      'Quote sent': 'A quote is ready for your review',
      'Quote accepted': 'Your quote was approved'
    };
    return labels[event.title] || 'Project update';
  }

  function renderRecentUpdatesFeed() {
    var title = activeProfile.role === 'customer' ? 'Project updates'
      : activeProfile.role === 'freelancer' ? 'Recent team activity'
        : 'Recent activity';
    var updates = notificationEvents().filter(function (event) {
      return event.event_kind !== 'team_mention' && event.event_kind !== 'task_reminder';
    }).slice(0, 6);
    var items = updates.map(function (event) {
      var announcement = event.event_kind === 'announcement';
      var project = !announcement && projectCache.find(function (item) { return item.id === event.project_id; });
      var label = announcement ? 'Announcement'
        : project ? project.title
          : 'Project update';
      var headline = announcement ? event.title
        : activeProfile.role === 'customer' ? clientEventTitle(event)
          : event.title;
      var detail = announcement ? event.description
        : activeProfile.role === 'customer' || !event.description ? ''
          : event.description;
      var destination = announcement
        ? '<a class="client-desk-update" href="' + escapeHtml(event.href) + '"' + (event.href.indexOf('https://') === 0 ? ' target="_blank" rel="noopener noreferrer"' : '') + '>'
        : '<a class="client-desk-update" href="#portal-' + (activeProfile.role === 'freelancer' ? 'tasks' : 'projects') + '" data-portal-page="' + (activeProfile.role === 'freelancer' ? 'tasks' : 'projects') + '" data-open-project="' + escapeHtml(event.project_id) + '" data-open-section="deliverables">';
      return '<li>' + destination + '<span class="client-desk-update-label">' + escapeHtml(label) + '</span><strong>' + escapeHtml(headline) + '</strong>' +
        (detail ? '<span class="client-desk-update-detail">' + escapeHtml(detail) + '</span>' : '') +
        '<time datetime="' + escapeHtml(event.created_at) + '">' + escapeHtml(relativeTime(event.created_at)) + '</time></a></li>';
    }).join('');
    return '<section class="client-desk-dashboard-widget client-desk-updates-feed" aria-labelledby="recentUpdatesHeading"><div class="client-desk-section-head"><h2 id="recentUpdatesHeading">' + title + '</h2></div>' +
      (items ? '<ol>' + items + '</ol>' : '<p class="client-desk-footnote">Updates will appear here as project work progresses.</p>') +
      '</section>';
  }

  function notificationId(event) {
    return event.id || [event.project_id, event.created_at, event.title].join('|');
  }

  function notificationIsRead(event) {
    return Boolean(event.read_at) || notificationState.read.indexOf(notificationId(event)) !== -1;
  }

  async function markTeamMentionsRead(events) {
    var ids = events.filter(function (event) {
      return event.event_kind === 'team_mention' && !event.read_at;
    }).map(function (event) { return event.id; });
    if (!ids.length) return;
    var readAt = new Date().toISOString();
    var result = await client.from('team_message_mentions').update({ read_at: readAt }).in('id', ids);
    if (result.error) throw result.error;
    (relatedData.teamMentions || []).forEach(function (mention) {
      if (ids.indexOf(mention.id) !== -1) mention.read_at = readAt;
    });
  }

  function saveNotificationState() {
    if (notificationStorageKey) localStorage.setItem(notificationStorageKey, JSON.stringify(notificationState));
  }

  function loadPortalPreferences(profileId) {
    notificationStorageKey = 'fixerctrl.portal.notifications.' + profileId;
    dashboardStorageKey = 'fixerctrl.portal.dashboard.' + profileId;
    projectViewStorageKey = 'fixerctrl.portal.projects.view.' + profileId;
    projectPipelineView = localStorage.getItem(projectViewStorageKey) === 'board' ? 'board' : 'list';
    var savedNotifications = localStorage.getItem(notificationStorageKey);
    if (savedNotifications) {
      try {
        var parsedNotifications = JSON.parse(savedNotifications);
        notificationState = {
          read: Array.isArray(parsedNotifications.read) ? parsedNotifications.read : [],
          archived: Array.isArray(parsedNotifications.archived) ? parsedNotifications.archived : [],
          showEarlier: false,
          showAll: false
        };
      } catch (_error) {
        notificationState = { read: [], archived: [], showEarlier: false, showAll: false };
      }
    } else notificationState = { read: [], archived: [], showEarlier: false, showAll: false };
    var savedDashboard = localStorage.getItem(dashboardStorageKey);
    if (savedDashboard) {
      try {
        var parsedDashboard = JSON.parse(savedDashboard);
        dashboardPreferences = {
          order: Array.isArray(parsedDashboard.order) ? parsedDashboard.order : [],
          hidden: Array.isArray(parsedDashboard.hidden) ? parsedDashboard.hidden : []
        };
      } catch (_error) {
        dashboardPreferences = { order: [], hidden: [] };
      }
    } else dashboardPreferences = { order: [], hidden: [] };
  }

  function dashboardWidgetDefinitions() {
    if (activeProfile.role === 'owner') return [
      ['invoice-overview', 'Invoice Overview'],
      ['team-workload', 'Team Workload']
    ];
    if (activeProfile.role === 'freelancer') return [
      ['today-tasks', 'Today’s Tasks'],
      ['deadlines-week', 'Deadlines This Week']
    ];
    return [['project-progress', 'Project Snapshot']];
  }

  function saveDashboardPreferences() {
    if (dashboardStorageKey) localStorage.setItem(dashboardStorageKey, JSON.stringify(dashboardPreferences));
  }

  function renderDashboardCustomization() {
    var widgetMap = dashboardWidgetDefinitions();
    var defaults = widgetMap.map(function (widget) { return widget[0]; });
    var order = dashboardPreferences.order.filter(function (key) { return defaults.indexOf(key) !== -1; });
    defaults.forEach(function (key) { if (order.indexOf(key) === -1) order.push(key); });
    var widgets = order.map(function (key) { return widgetMap.find(function (widget) { return widget[0] === key; }); });
    var description = widgets.length > 1
      ? 'Choose which widgets to show and adjust their order.'
      : 'Choose whether to show the project snapshot.';
    return '<details class="client-desk-dashboard-customize"><summary>Customize Dashboard</summary><p>' + description + '</p><div class="client-desk-dashboard-widget-settings">' + widgets.map(function (widget, index) {
      var hidden = dashboardPreferences.hidden.indexOf(widget[0]) !== -1;
      var moveControls = widgets.length > 1
        ? '<span><button type="button" data-action="dashboard-widget-move" data-widget="' + widget[0] + '" data-direction="up" aria-label="Move ' + widget[1] + ' up"' + (index === 0 ? ' disabled' : '') + '>↑</button><button type="button" data-action="dashboard-widget-move" data-widget="' + widget[0] + '" data-direction="down" aria-label="Move ' + widget[1] + ' down"' + (index === widgets.length - 1 ? ' disabled' : '') + '>↓</button></span>'
        : '';
      return '<div><label><input type="checkbox" data-action="dashboard-widget-toggle" data-widget="' + widget[0] + '"' + (hidden ? '' : ' checked') + '> ' + widget[1] + '</label>' + moveControls + '</div>';
    }).join('') + '</div><button type="button" data-action="dashboard-widget-reset">Reset to defaults</button></details>';
  }

  function applyDashboardPreferences() {
    var container = portalRoot && portalRoot.querySelector('.client-desk-dashboard-widgets');
    if (!container) return;
    var widgets = Array.prototype.slice.call(container.querySelectorAll('[data-dashboard-widget]'));
    var definitions = dashboardWidgetDefinitions().map(function (widget) { return widget[0]; });
    var order = dashboardPreferences.order.filter(function (key) { return definitions.indexOf(key) !== -1; });
    definitions.forEach(function (key) { if (order.indexOf(key) === -1) order.push(key); });
    order.forEach(function (key) {
      var widget = widgets.find(function (item) { return item.dataset.dashboardWidget === key; });
      if (!widget) return;
      container.appendChild(widget);
      widget.hidden = dashboardPreferences.hidden.indexOf(key) !== -1;
    });
    var customize = portalRoot.querySelector('.client-desk-dashboard-customize');
    if (customize) {
      dashboardWidgetDefinitions().forEach(function (definition) {
        var input = customize.querySelector('[data-widget="' + definition[0] + '"]');
        if (input) input.checked = dashboardPreferences.hidden.indexOf(definition[0]) === -1;
      });
    }
  }

  function renderNotificationPanel() {
    var events = notificationEvents();
    var archived = notificationState.archived;
    var activeEvents = events.filter(function (event) {
      return archived.indexOf(notificationId(event)) === -1;
    });
    var list = notificationState.showEarlier
      ? events.filter(function (event) { return archived.indexOf(notificationId(event)) !== -1; })
      : activeEvents.slice(0, notificationState.showAll ? activeEvents.length : 10);
    var grouped = { today: [], earlier: [] };
    var today = new Date().toDateString();
    list.forEach(function (event) {
      grouped[new Date(event.created_at).toDateString() === today ? 'today' : 'earlier'].push(event);
    });
    function renderGroup(title, items) {
      if (!items.length) return '';
      return '<li class="client-desk-notification-group">' + title + '</li>' + items.map(function (event) {
        var project = projectCache.find(function (item) { return item.id === event.project_id; });
        var eventId = notificationId(event);
        var link = event.event_kind === 'announcement'
          ? '<a href="' + escapeHtml(event.href) + '"' + (event.href.indexOf('https://') === 0 ? ' target="_blank" rel="noopener noreferrer"' : '') + '><strong>' + escapeHtml(event.title) + '</strong><span>' + escapeHtml(event.description || '') + '</span><small>' + escapeHtml(event.link_label || 'View update') + ' / ' + escapeHtml(dateLabel(event.created_at)) + '</small></a>'
          : event.event_kind === 'task_reminder'
          ? '<a href="#portal-calendar" data-portal-page="calendar" data-calendar-date="' + escapeHtml(event.due_date) + '"><strong>' + escapeHtml(event.title) + '</strong><span>' + escapeHtml(project ? project.title : 'Project') + ' / ' + escapeHtml(event.description || '') + '</span><small>Due ' + escapeHtml(dateLabel(event.due_date)) + '</small></a>'
          : event.event_kind === 'team_mention'
          ? '<a href="#portal-communication" data-portal-page="communication" data-open-team-message="' + escapeHtml(event.message_id) + '" data-mention-id="' + escapeHtml(event.id) + '"><strong>' + escapeHtml(event.title) + '</strong><span>' + escapeHtml(event.description || 'Open the group conversation') + '</span><small>' + escapeHtml(dateLabel(event.created_at)) + '</small></a>'
          : '<a href="#portal-' + (activeProfile.role === 'freelancer' ? 'tasks' : 'projects') + '" data-portal-page="' + (activeProfile.role === 'freelancer' ? 'tasks' : 'projects') + '" data-open-project="' + escapeHtml(event.project_id) + '" data-open-section="deliverables"><strong>' + escapeHtml(activeProfile.role === 'customer' ? clientEventTitle(event) : event.title) + '</strong><span>' + escapeHtml(project ? project.title : 'Project update') + (activeProfile.role === 'customer' || !event.description ? '' : ' / ' + escapeHtml(event.description)) + '</span><small>' + escapeHtml(dateLabel(event.created_at)) + '</small></a>';
        return '<li class="client-desk-notification-item' + (notificationIsRead(event) ? '' : ' is-unread') + '">' + link + (!notificationState.showEarlier ? '<button type="button" data-action="dismiss-notification" data-notification="' + escapeHtml(eventId) + '" aria-label="Dismiss update">×</button>' : '') + '</li>';
      }).join('');
    }
    var items = renderGroup('Today', grouped.today) + renderGroup('Earlier', grouped.earlier);
    if (!items) items = '<li class="client-desk-notification-empty">You’re all caught up.</li>';
    var earlierCount = events.filter(function (event) { return archived.indexOf(notificationId(event)) !== -1; }).length;
    var viewControls = notificationState.showEarlier
      ? '<button type="button" data-action="view-notifications">Back to recent updates</button>'
      : (activeEvents.length > 10 ? '<button type="button" data-action="view-all-notifications">View all updates</button>' : '') +
        (activeEvents.length ? '<button type="button" data-action="archive-notifications">Clear all</button>' : '');
    if (!notificationState.showEarlier && earlierCount) viewControls += '<button type="button" data-action="view-earlier-notifications">View earlier notifications (' + earlierCount + ')</button>';
    return '<div class="client-desk-popover" data-notification-panel role="dialog" aria-label="Notifications" hidden><div class="client-desk-popover-head"><strong>' + (notificationState.showEarlier ? 'Earlier Notifications' : 'Recent Updates') + '</strong><button type="button" data-action="close-notifications" aria-label="Close notifications">Close</button></div><ul>' + items + '</ul><div class="client-desk-notification-actions">' + viewControls + '</div></div>';
  }

  function renderNotifications(profile) {
    if (!profile) return '';
    return '<div class="client-desk-popover-wrap">' + renderNotificationPanel() + '</div>';
  }

  async function queryPortalAnnouncements() {
    var query = client.from('site_announcements').select('id,title,body,link_label,href,audience,published_at,expires_at,is_published,created_at,updated_at').order('published_at', { ascending: false });
    if (activeProfile.role !== 'owner') {
      var now = new Date().toISOString();
      query = query.eq('is_published', true)
        .in('audience', ['portal', 'both'])
        .lte('published_at', now)
        .or('expires_at.is.null,expires_at.gt.' + now);
    }
    var result = await query;
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function refreshPortalAnnouncements() {
    if (!activeProfile || !client) return;
    try {
      relatedData.announcements = await queryPortalAnnouncements();
      refreshNotificationPanel();
      var updatesFeed = currentPortalPage === 'dashboard' && portalRoot && portalRoot.querySelector('.client-desk-updates-feed');
      if (updatesFeed) updatesFeed.outerHTML = renderRecentUpdatesFeed();
    } catch (error) {
      setStatus(error.message || 'Announcements could not be refreshed. Retry from the portal.', true);
    }
  }

  function recentActivityCount() {
    return notificationEvents().slice(0, 10).filter(function (event) {
      return !notificationIsRead(event) && notificationState.archived.indexOf(notificationId(event)) === -1;
    }).length;
  }

  function refreshNotificationPanel() {
    var existing = portalRoot && portalRoot.querySelector('[data-notification-panel]');
    var wasHidden = existing && existing.hidden;
    if (existing) {
      existing.outerHTML = renderNotificationPanel();
      var updatedPanel = portalRoot.querySelector('[data-notification-panel]');
      if (updatedPanel) updatedPanel.hidden = wasHidden;
    }
    var badge = portalRoot && portalRoot.querySelector('.client-desk-notification-count');
    if (badge) {
      var count = recentActivityCount();
      badge.textContent = count || '';
      badge.setAttribute('aria-label', count + ' unread updates');
    }
  }

  function applyPortalTheme() {
    var app = portalRoot && portalRoot.querySelector('.client-desk-app');
    if (app) app.dataset.theme = portalTheme;
    var button = portalRoot && portalRoot.querySelector('[data-action="theme"]');
    if (button) button.innerHTML = portalIcon(portalTheme === 'light' ? 'moon' : 'sun') + (portalTheme === 'light' ? 'Use dark appearance' : 'Use light appearance');
  }
  window.addEventListener('fixerctrl:themechange', function (event) {
    if (event.detail !== 'light' && event.detail !== 'dark') return;
    portalTheme = event.detail;
    applyPortalTheme();
  });

  function renderShell(content, profile) {
    var name = profile ? (profile.display_name || profile.email || 'Client') : 'Secure access';
    var role = profile ? (profile.role === 'owner' ? 'Owner' : profile.role === 'freelancer' ? 'Staff' : profile.role === 'student' ? 'Student' : profile.role === 'deleted' ? 'Access removal in progress' : 'Client') : '';
    var portalTitle = !profile || profile.role === 'customer' || profile.role === 'deleted' ? 'Backspace · Client Portal' : profile.role === 'freelancer' ? 'Backspace · Staff Portal' : profile.role === 'student' ? 'Backspace · Student Portal' : 'Backspace · Management Portal';
    var portalDescription = profile && profile.role === 'owner'
      ? 'Manage projects, team assignments, and site announcements.'
      : profile && profile.role === 'freelancer'
        ? 'Review assigned work, project updates, and shared documents.'
        : profile && profile.role === 'student'
          ? 'Learn, practice, track progress, and prepare for CompTIA Network+ N10-009.'
          : 'Follow project progress, review deliverables, and manage agreed payments.';
    var navigation = portalNavigation(profile);
    var secureLabel = window.isSecureContext ? (profile ? 'Secure session' : 'Secure connection') : 'Connection not secure';
    var secureIndicator = '<span class="client-desk-security-indicator">' + portalIcon('lock') + '<span>' + secureLabel + '</span></span>';
    var mobileNav = profile && navigation.length ? renderMobileNavigation(navigation) : '';
    var portalHeader = '<header class="client-desk-portal-header"><div class="client-desk-portal-heading"><p class="client-desk-kicker">Backspace · Private workspace</p><h1>' + portalTitle + '</h1><p>' + portalDescription + '</p></div>' + secureIndicator + mobileNav + '</header>';
    if (!profile || !navigation.length) {
      portalRoot.innerHTML = '<div class="client-desk-app" data-theme="' + portalTheme + '">' + portalHeader + '<main class="client-desk-main-content">' + content + '</main>' + portalFooter() + '</div>';
      return;
    }

    var navLinks = renderNavigationLinks(navigation);
    var searchLabel = currentPortalPage === 'tasks' ? 'Search task title, project, or staff'
      : currentPortalPage === 'team' ? 'Search team name or email'
        : currentPortalPage === 'calendar' ? 'Search tasks, projects, assignees, or status' : 'Search projects, clients, or staff';
    var searchablePage = currentPortalPage === 'projects' || currentPortalPage === 'tasks' || currentPortalPage === 'team' || currentPortalPage === 'calendar';
    var searchValue = currentPortalPage === 'tasks' && profile.role === 'owner'
      ? taskQueueState.query
      : currentPortalPage === 'projects' ? projectPipelineState.query
        : currentPortalPage === 'team' ? teamDirectoryState.query
          : currentPortalPage === 'calendar' ? calendarQuery : '';
    var search = searchablePage ? '<div class="field search client-desk-toolbar-search"><label for="portalSearch">' + searchLabel + '</label><div class="search-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="5.5"></circle><path d="M16 16L21 21"></path></svg><input id="portalSearch" type="search" data-portal-search value="' + escapeHtml(searchValue) + '" placeholder="' + searchLabel + '" aria-keyshortcuts="Control+K Meta+K"></div></div>' : '';
    var notifications = renderNotifications(profile);
    var currentLabel = portalPageTitle(currentPortalPage);
    var accountMenu = '<a class="client-desk-avatar client-desk-avatar-link" href="#portal-profile" data-portal-page="profile" data-portal-avatar aria-label="Open your profile" title="Open your profile"><img class="client-desk-avatar-photo" data-portal-avatar-photo alt="" hidden><span data-portal-avatar-initials aria-hidden="true">' + escapeHtml(initials(profile)) + '</span></a><details class="client-desk-user-menu" id="clientDeskProfile"><summary><span><strong>' + escapeHtml(name) + '</strong><small>' + escapeHtml(role) + '</small></span><span class="client-desk-menu-chevron" aria-hidden="true">⌄</span></summary><div class="client-desk-user-popover"><p>' + escapeHtml(profile.email || '') + '</p>' + renderPortalSwitcher(profile) + '<button type="button" data-action="theme">' + portalIcon(portalTheme === 'light' ? 'moon' : 'sun') + (portalTheme === 'light' ? 'Use dark appearance' : 'Use light appearance') + '</button><button type="button" data-action="signout">Sign Out</button></div></details>';
    portalRoot.innerHTML = '<div class="client-desk-app" data-theme="' + portalTheme + '">' + portalHeader + '<nav class="client-desk-workspace-nav" aria-label="Portal sections">' + navLinks + '</nav><div class="client-desk-toolbar">' + search + '<div class="client-desk-top-actions"><div class="client-desk-notification-wrap"><button class="client-desk-icon-button" type="button" data-action="notifications" aria-label="Recent project updates" aria-expanded="false">' + portalIcon('bell') + '<span class="client-desk-notification-count" aria-label="' + recentActivityCount() + ' unread updates">' + (recentActivityCount() || '') + '</span></button>' + notifications + '</div><a class="client-desk-icon-button client-desk-help-button" href="#/contact" aria-label="Contact support">' + portalIcon('help') + '</a>' + accountMenu + '</div></div><div class="client-desk-breadcrumb"><a href="#portal-dashboard" data-portal-page="dashboard" data-back-dashboard' + (currentLabel === 'Dashboard' || currentLabel === 'Overview' ? ' hidden' : '') + '>Back to Dashboard</a><span>Portal</span><span aria-hidden="true">/</span><strong data-current-section>' + escapeHtml(currentLabel) + '</strong></div><main class="client-desk-main-content">' + content + '</main>' + portalFooter() + '</div>';
    loadProfilePhoto(
      profile.profile_photo_path,
      portalRoot.querySelector('[data-portal-avatar-photo]'),
      portalRoot.querySelector('[data-portal-avatar-initials]')
    );
  }

  function portalFooter() {
    return '<footer class="client-desk-footer"><a href="#/contact">Support</a><a href="#/terms">Privacy Policy &amp; Terms</a><span>' + portalIcon('lock') + ' Secure Portal</span></footer>';
  }

  function showSetupRequired(message) {
    renderShell('<div class="client-desk-form"><p class="client-desk-kicker">Private Workspace</p><h2>Secure Sign-In Is Unavailable</h2>' +
      '<p>The secure sign-in service is not available, and this page does not store client information.</p>' +
      '<div class="client-desk-notice"><div><strong>Contact support for assistance</strong><p>' + escapeHtml(message || 'The portal is not configured for secure access yet.') + ' New requests and payments cannot be submitted until service is restored.</p></div></div>' +
      '<p class="client-desk-footnote">For assistance, use the <a href="#/contact">contact page</a>.</p></div>', null);
  }

  function loadSupabase(done, failed) {
    if (window.supabase && window.supabase.createClient) return done();
    var reportLoadFailure = function () {
      failed(new Error('Secure sign-in could not be loaded. Check your connection and try again.'));
    };
    var existing = document.querySelector('script[data-supabase-client]');
    if (existing) {
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', reportLoadFailure, { once: true });
      return;
    }
    var script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0';
    script.integrity = 'sha384-gnyZit14c5lnGcarmA166QQjjJXpucw25ogZXuwH3HxxY904zHkBqmxVpelsPorb';
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.dataset.supabaseClient = 'true';
    script.onload = done;
    script.onerror = reportLoadFailure;
    document.head.appendChild(script);
  }

  function initializeAuthClient() {
    if (client) return Promise.resolve(client);
    if (clientInitialization) return clientInitialization;
    var config = window.FIXERCTRL_PORTAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      return Promise.reject(new Error('The secure sign-in service has not been configured yet.'));
    }
    clientInitialization = new Promise(function (resolve, reject) {
      loadSupabase(function () {
        if (!window.supabase || !window.supabase.createClient) {
          reject(new Error('The authentication library did not initialize.'));
          return;
        }
        client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
        client.auth.onAuthStateChange(function (_event, session) {
          var user = session && session.user;
          updateSiteAccountAvatar(user);
          if (user) refreshSiteAccountProfile(user);
          if (portalRoot && portalRoot.isConnected) window.setTimeout(function () { onSession(session); }, 0);
        });
        resolve(client);
      }, reject);
    });
    return clientInitialization;
  }

  function loadProfilePhoto(path, imageNode, fallbackNode, signedUrlRequest) {
    if (!imageNode) return;
    imageNode.dataset.photoPath = path || '';
    imageNode.hidden = true;
    imageNode.removeAttribute('src');
    if (fallbackNode) fallbackNode.hidden = false;
    if (!path || !client) return;
    (signedUrlRequest || client.storage.from('client-profile-photos').createSignedUrl(path, 3600)).then(function (response) {
      if (response.error) throw response.error;
      if (imageNode.dataset.photoPath !== path) return;
      imageNode.onload = function () {
        if (imageNode.dataset.photoPath !== path) return;
        imageNode.hidden = false;
        if (fallbackNode) fallbackNode.hidden = true;
      };
      imageNode.onerror = function () {
        if (imageNode.dataset.photoPath !== path) return;
        imageNode.hidden = true;
        if (fallbackNode) fallbackNode.hidden = false;
        console.error('A profile photo could not be displayed.');
      };
      imageNode.src = response.data.signedUrl;
    }).catch(function (error) {
      if (imageNode.dataset.photoPath !== path) return;
      console.error('A profile photo could not be loaded.', error);
    });
  }

  function updateSiteAccountAvatar(user, storedProfile) {
    var avatar = document.getElementById('siteAccountAvatar');
    if (!avatar) return;
    if (!user) {
      avatar.hidden = true;
      avatar.dataset.userId = '';
      var photo = avatar.querySelector('[data-site-account-photo]');
      var initialsNode = avatar.querySelector('[data-site-account-initials]');
      if (photo) {
        photo.dataset.photoPath = '';
        photo.hidden = true;
        photo.removeAttribute('src');
      }
      if (initialsNode) initialsNode.hidden = false;
      return;
    }
    avatar.dataset.userId = user.id;
    var profile = storedProfile || (activeProfile && activeProfile.id === user.id
      ? activeProfile
      : {
        id: user.id,
        email: user.email,
        display_name: user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)
      });
    var name = profile.display_name || profile.email || 'Signed-in user';
    var initialsNode = avatar.querySelector('[data-site-account-initials]');
    var emailNode = avatar.querySelector('[data-site-account-email]');
    var photoNode = avatar.querySelector('[data-site-account-photo]');
    if (initialsNode) initialsNode.textContent = initials(profile);
    if (emailNode) emailNode.textContent = profile.email || '';
    loadProfilePhoto(profile.profile_photo_path, photoNode, initialsNode);
    avatar.setAttribute('aria-label', 'Open Client Portal for ' + name);
    avatar.title = 'Client Portal profile · ' + name;
    avatar.hidden = false;
  }

  function refreshSiteAccountProfile(user) {
    if (!client || !user) return;
    client.from('client_profiles')
      .select('id,email,display_name,profile_photo_path')
      .eq('id', user.id)
      .maybeSingle()
      .then(function (response) {
        if (response.error) throw response.error;
        var avatar = document.getElementById('siteAccountAvatar');
        if (!avatar || avatar.dataset.userId !== user.id) return;
        if (response.data) updateSiteAccountAvatar(user, response.data);
      })
      .catch(function (error) {
        console.error('The signed-in profile photo could not be loaded.', error);
      });
  }

  function initializeSiteAccountAvatar() {
    var avatar = document.getElementById('siteAccountAvatar');
    var navigation = document.getElementById('mainNav');
    var tools = document.querySelector('#siteHeader .tools');
    if (!avatar || !navigation || !tools) return;

    function placeAvatar() {
      var isMobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
      var parent = isMobile ? navigation : tools;
      if (avatar.parentNode !== parent) parent.appendChild(avatar);
    }

    placeAvatar();
    if (window.matchMedia) {
      var mobileNavigation = window.matchMedia('(max-width: 900px)');
      if (typeof mobileNavigation.addEventListener === 'function') mobileNavigation.addEventListener('change', placeAvatar);
      else if (typeof mobileNavigation.addListener === 'function') mobileNavigation.addListener(placeAvatar);
    }
    var config = window.FIXERCTRL_PORTAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) return;
    initializeAuthClient().then(function (authClient) {
      return authClient.auth.getSession();
    }).then(function (response) {
      if (response.error) throw response.error;
      var user = response.data.session && response.data.session.user;
      updateSiteAccountAvatar(user);
      if (user) refreshSiteAccountProfile(user);
    }).catch(function (error) {
      console.error('The signed-in navigation account could not be loaded.', error);
    });
  }

  function renderSignIn() {
    renderShell('<div class="client-desk-form"><p class="client-desk-kicker">Secure Portal Access</p><h2>Sign In</h2>' +
      '<p>Sign in once. Your Admin-approved workspaces are available from your account menu; requesting a portal does not grant access.</p>' +
      '<div class="client-desk-account-choice" role="group" aria-label="Choose account type"><button type="button" class="btn" data-action="choose-account-type" data-account-type="customer">I am a Client</button><button type="button" class="btn ghost" data-action="choose-account-type" data-account-type="student">I am a Student</button></div>' +
      '<form class="client-desk-message-form" data-action="signin"><div class="field"><label class="client-desk-label" for="portalEmail">Email address</label><input id="portalEmail" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></div>' +
      '<div class="field"><label class="client-desk-label" for="portalPassword">Password</label><input id="portalPassword" name="password" type="password" autocomplete="current-password" required></div>' +
      '<button class="btn" type="submit">Sign in</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>' +
      '<details class="client-desk-card"><summary><strong>New to the portal? Create an Account</strong></summary><p>New accounts are reviewed by an admin before portal access is enabled.</p><form class="client-desk-message-form" data-action="signup">' +
      '<div class="field"><label class="client-desk-label" for="signupName">Your name</label><input id="signupName" name="name" type="text" autocomplete="name" maxlength="100" required></div>' +
      '<div class="field"><label class="client-desk-label" for="signupEmail">Email address</label><input id="signupEmail" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></div>' +
      '<div class="field"><label class="client-desk-label" for="signupPassword">Create a password</label><input id="signupPassword" name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div class="field"><label class="client-desk-label" for="signupRole">Portal requested</label><select id="signupRole" name="portal_role"><option value="customer">Client</option><option value="student">Student</option></select><small class="client-desk-footnote">This is only a request. An Admin must approve the portal before you can access it.</small></div>' +
      '<button class="btn ghost" type="submit">Create account</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></details>' +
      '<details class="client-desk-card"><summary><strong>Management Sign-In Assistance</strong></summary><p>Management and staff accounts are created by the project owner. Public registration cannot grant management or staff access.</p><p class="client-desk-footnote">If you cannot sign in, <a href="#/contact">contact FixerCtrl</a>.</p></details>' +
      '<p class="client-desk-footnote">Student access is free during launch. Project records and course progress remain private to your account.</p></div>', null);
  }

  function renderServiceStore() {
    var groups = [];
    serviceCatalog.forEach(function (service) {
      var group = groups.find(function (entry) { return entry.title === service.group; });
      if (!group) {
        group = { title: service.group, services: [] };
        groups.push(group);
      }
      group.services.push(service);
    });
    var serviceGroups = groups.map(function (group) {
      return '<section class="client-desk-service-group"><h3>' + escapeHtml(group.title) + '</h3><div class="client-desk-service-grid">' + group.services.map(function (service) {
        var selected = serviceCart.indexOf(service.id) !== -1;
        return '<article class="client-desk-service-card"><div class="client-desk-service-card-heading"><div><h4>' + escapeHtml(service.title) + '</h4><p>' + escapeHtml(service.description) + '</p></div><strong>' + escapeHtml(service.price) + '</strong></div><button class="btn ' + (selected ? 'ghost' : '') + '" type="button" data-action="toggle-service-cart" data-service-id="' + escapeHtml(service.id) + '" aria-pressed="' + selected + '">' + (selected ? 'Remove from cart' : 'Add to cart') + '</button></article>';
      }).join('') + '</div></section>';
    }).join('');
    var cartItems = serviceCart.map(function (id) {
      return serviceCatalog.find(function (service) { return service.id === id; });
    }).filter(Boolean);
    var cartMarkup = cartItems.length
      ? '<ul class="client-desk-service-cart-list">' + cartItems.map(function (service) {
        return '<li><span><strong>' + escapeHtml(service.title) + '</strong><small>' + escapeHtml(service.price) + '</small></span><button class="btn ghost" type="button" data-action="toggle-service-cart" data-service-id="' + escapeHtml(service.id) + '" aria-label="Remove ' + escapeHtml(service.title) + ' from cart">Remove</button></li>';
      }).join('') + '</ul>'
      : '<p class="client-desk-empty">Your cart is empty. Add a service to request a quote.</p>';
    return '<div class="client-desk-service-store" data-service-store><div class="client-desk-page-heading"><div><p class="client-desk-kicker">Choose what you need</p><h2>Services</h2><p class="client-desk-footnote">Add one or more services. We’ll review the request and send a written quote before any payment is due.</p></div></div><div class="client-desk-service-layout"><div class="client-desk-service-catalog"><div class="client-desk-section-head"><h3>Browse services</h3><p class="client-desk-footnote">Starting prices are estimates; custom work is quoted before you commit.</p></div>' + serviceGroups + '</div><aside class="client-desk-service-cart" aria-labelledby="serviceCartHeading"><header><div><h3 id="serviceCartHeading">Your cart</h3><p class="client-desk-footnote">' + cartItems.length + (cartItems.length === 1 ? ' service selected' : ' services selected') + '</p></div></header>' + cartMarkup + '<p class="client-desk-service-payment-note">No payment or bank details are collected here. After you approve the written quote and deposit, payment can be made through hosted checkout when configured.</p><a class="btn ghost client-desk-service-agent" href="#/contact">Ask an agent before proceeding</a><form class="client-desk-message-form client-desk-service-request" data-action="request"><div class="field"><label class="client-desk-label" for="serviceRequestTitle">Request name</label><input id="serviceRequestTitle" name="title" type="text" maxlength="120" required value="Service request"></div><div class="field"><label class="client-desk-label" for="serviceRequestCategory">Main service area</label><select id="serviceRequestCategory" name="service" required>' + categories.map(function (item) { return '<option value="' + item[0] + '">' + escapeHtml(item[1]) + '</option>'; }).join('') + '</select></div><div class="field"><label class="client-desk-label" for="serviceRequestNotes">Anything else we should know? (Optional)</label><textarea id="serviceRequestNotes" name="description" maxlength="3500" placeholder="Include goals, preferred hours for special work, or any context that will help us prepare your quote."></textarea></div><div class="field"><label class="client-desk-label" for="serviceRequestDue">Preferred deadline (optional)</label><input id="serviceRequestDue" name="preferred_date" type="date"></div><button class="btn" type="submit"' + (cartItems.length ? '' : ' disabled') + '>Request a quote</button><p class="client-desk-footnote">Staff will confirm scope, rates, deposit, and timing in the portal. You can message an agent before accepting.</p><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></aside></div></div>';
  }

  function projectEvents(projectId) {
    return (relatedData.events || []).filter(function (row) { return row.project_id === projectId; });
  }

  function projectChecklist(projectId) {
    return (relatedData.checklist || []).filter(function (row) { return row.project_id === projectId; });
  }

  function projectMessages(projectId) {
    return (relatedData.messages || []).filter(function (row) { return row.project_id === projectId; });
  }

  function renderMessageReactions(messageId) {
    var reactions = (relatedData.messageReactions || []).filter(function (reaction) { return reaction.message_id === messageId; });
    var usedEmojis = messageReactionEmojis.filter(function (emoji) {
      return reactions.some(function (reaction) { return reaction.emoji === emoji; });
    });
    var reactionPills = usedEmojis.map(function (emoji) {
      var matching = reactions.filter(function (reaction) { return reaction.emoji === emoji; });
      var selected = matching.some(function (reaction) { return reaction.user_id === activeProfile.id; });
      return '<button class="client-desk-chat-reaction' + (selected ? ' is-selected' : '') + '" type="button" data-action="toggle-message-reaction" data-message="' + escapeHtml(messageId) + '" data-emoji="' + escapeHtml(emoji) + '" aria-pressed="' + selected + '" aria-label="' + matching.length + ' reactions, react with ' + escapeHtml(emoji) + '"><span aria-hidden="true">' + escapeHtml(emoji) + '</span><span>' + matching.length + '</span></button>';
    }).join('');
    var picker = '<details class="client-desk-reaction-picker"><summary aria-label="Add a reaction" title="Add a reaction">+</summary><div role="group" aria-label="Choose a reaction">' + messageReactionEmojis.map(function (emoji) {
      return '<button type="button" data-action="toggle-message-reaction" data-message="' + escapeHtml(messageId) + '" data-emoji="' + escapeHtml(emoji) + '" aria-label="React with ' + escapeHtml(emoji) + '">' + escapeHtml(emoji) + '</button>';
    }).join('') + '</div></details>';
    return '<div class="client-desk-chat-reactions" data-message-reactions="' + escapeHtml(messageId) + '">' + reactionPills + picker + '</div>';
  }

  function projectInvoices(projectId) {
    return (relatedData.invoices || []).filter(function (row) { return row.project_id === projectId; });
  }

  function projectQuotes(projectId) {
    return (relatedData.quotes || []).filter(function (row) { return row.project_id === projectId; });
  }

  function projectStages(projectId) {
    return (relatedData.stages || []).filter(function (row) { return row.project_id === projectId; });
  }

  function stageSteps(stageId) {
    return (relatedData.steps || []).filter(function (row) { return row.stage_id === stageId && !row.is_internal; });
  }

  function stepStatusLabel(status) {
    var match = stepStatuses.find(function (entry) { return entry[0] === status; });
    return match ? match[1] : 'Not Started';
  }

  function displayStatus(status, recordType) {
    var labels = {
      sent: 'Awaiting Approval',
      accepted: 'Approved',
      paid: 'Paid',
      scheduled: 'Scheduled',
      overdue: 'Overdue',
      failed: 'Action Required',
      draft: 'Draft',
      cancelled: 'Cancelled',
      rejected: 'Declined',
      pending: 'Awaiting Approval'
    };
    if (status === 'sent' && recordType === 'invoice') return 'Awaiting Payment';
    if (labels[status]) return labels[status];
    return String(status || 'Pending').replace(/[_-]+/g, ' ').replace(/\b\w/g, function (letter) { return letter.toUpperCase(); });
  }

  function stageProgress(stage) {
    var steps = stageSteps(stage.id);
    if (!steps.length) return 0;
    return Math.round(steps.filter(function (step) { return step.status === 'done'; }).length / steps.length * 100);
  }

  function projectProgress(projectId) {
    var stages = projectStages(projectId);
    if (!stages.length) return 0;
    return Math.round(stages.reduce(function (total, stage) { return total + stageProgress(stage); }, 0) / stages.length);
  }

  function renderProgressBar(value, label) {
    return '<div class="client-desk-progress" role="progressbar" aria-label="' + escapeHtml(label) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + value + '"><span style="width:' + value + '%"></span></div>';
  }

  function projectOverview(project) {
    var allSteps = (relatedData.steps || []).filter(function (step) { return step.project_id === project.id && !step.is_internal; });
    var stages = projectStages(project.id);
    allSteps.sort(function (left, right) {
      var leftStage = stages.findIndex(function (stage) { return stage.id === left.stage_id; });
      var rightStage = stages.findIndex(function (stage) { return stage.id === right.stage_id; });
      return leftStage - rightStage || left.position - right.position;
    });
    var reviewStep = allSteps.find(function (step) { return step.status === 'in_review'; });
    var nextStep = allSteps.find(function (step) { return step.status !== 'done'; });
    var customerItem = projectChecklist(project.id).find(function (item) { return item.owner_kind === 'customer' && !item.completed_at; });
    var lastEvent = projectEvents(project.id).slice(-1)[0];
    return {
      clientAction: customerItem ? customerItem.title : reviewStep ? 'Review ' + reviewStep.title : 'No action needed from you',
      nextMilestone: nextStep ? nextStep.title : 'All project steps complete',
      lastEvent: lastEvent
    };
  }

  function currentProjectStage(projectId) {
    var stages = projectStages(projectId);
    for (var index = 0; index < stages.length; index++) {
      var steps = stageSteps(stages[index].id);
      if (!steps.length || steps.some(function (step) { return step.status !== 'done'; })) return stages[index];
    }
    return null;
  }

  function stageDescription(stageKey, title) {
    var descriptions = {
      discovery: 'We confirm your goals, requirements and agreed scope.',
      design: 'We shape the visual direction and prepare the design for your feedback.',
      development: 'We build the agreed pages and features.',
      content: 'We add and refine your approved content and brand assets.',
      testing: 'We check the website across devices and test its key features.',
      launch: 'We prepare and publish your approved website.',
      support: 'We complete post-launch checks and share the handover.'
    };
    return descriptions[stageKey] || 'We are working through the agreed ' + String(title || 'project') + ' stage.';
  }

  function stageDisplayName(stage) {
    if (stage.stage_key === 'testing') return 'Testing';
    if (stage.stage_key === 'support') return 'Support';
    return stage.title;
  }

  function relativeTime(value) {
    if (!value) return 'No updates yet';
    var minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return minutes + ' minute' + (minutes === 1 ? '' : 's') + ' ago';
    var hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' hour' + (hours === 1 ? '' : 's') + ' ago';
    var days = Math.floor(hours / 24);
    if (days < 30) return days + ' day' + (days === 1 ? '' : 's') + ' ago';
    return dateLabel(value);
  }

  function renderStageTracker(project, interactive) {
    var stages = projectStages(project.id);
    var current = currentProjectStage(project.id);
    if (!stages.length) return '<p class="client-desk-footnote">Project stages will appear here when available.</p>';
    return '<ol class="client-desk-stage-tracker" aria-label="Project stages">' + stages.map(function (stage) {
      var steps = stageSteps(stage.id);
      var complete = steps.length > 0 && steps.every(function (step) { return step.status === 'done'; });
      var state = complete ? 'completed' : current && current.id === stage.id ? 'current' : 'upcoming';
      var stateLabel = state === 'completed' ? 'Completed' : state === 'current' ? 'We are here' : 'Upcoming';
      var icon = state === 'completed' ? '✓' : state === 'current' ? '●' : '○';
      var stageName = activeProfile.role === 'customer' ? stageDisplayName(stage) : stage.title;
      var summary = '<span class="client-desk-stage-icon" aria-hidden="true">' + icon + '</span><span class="client-desk-stage-name">' + escapeHtml(stageName) + '</span><span class="client-desk-stage-state">' + stateLabel + '</span>';
      return interactive
        ? '<li class="client-desk-stage-point is-' + state + '"><details><summary aria-label="' + escapeHtml(stage.title + ': ' + stateLabel) + '">' + summary + '</summary><p>' + escapeHtml(stageDescription(stage.stage_key, stage.title)) + '</p></details></li>'
        : '<li class="client-desk-stage-point is-' + state + '">' + summary + '</li>';
    }).join('') + '</ol>';
  }

  function renderClientProjectProgress(project) {
    var stages = projectStages(project.id);
    var current = currentProjectStage(project.id);
    var events = projectEvents(project.id).filter(function (event) { return event.visible_to_customer !== false; });
    var lastEvent = events[events.length - 1];
    var transitionMessage = '';
    if (lastEvent && ['Step completed', 'Deliverable approved'].indexOf(lastEvent.title) !== -1) {
      var completedIndex = stages.findIndex(function (stage) {
        var steps = stageSteps(stage.id);
        if (!steps.length || steps.some(function (step) { return step.status !== 'done' || !step.completed_at; })) return false;
        var latestCompletion = Math.max.apply(null, steps.map(function (step) { return new Date(step.completed_at).getTime(); }));
        return Math.abs(latestCompletion - new Date(lastEvent.created_at).getTime()) < 10000;
      });
      if (completedIndex !== -1) {
        var completedName = stageDisplayName(stages[completedIndex]);
        var followingName = stages[completedIndex + 1] ? stageDisplayName(stages[completedIndex + 1]) : '';
        transitionMessage = '<p class="client-desk-stage-transition" role="status">' + escapeHtml(completedName + ' complete. ' + (followingName ? followingName + ' has started.' : 'Your project stages are complete.')) + '</p>';
      }
    }
    var reviewStep = (relatedData.steps || []).find(function (step) { return step.project_id === project.id && !step.is_internal && step.status === 'in_review'; });
    var checklistItem = projectChecklist(project.id).find(function (item) { return item.owner_kind === 'customer' && !item.is_internal && !item.completed_at; });
    var pendingQuote = projectQuotes(project.id).find(function (quote) { return quote.status === 'sent'; });
    var pendingInvoice = projectInvoices(project.id).find(function (invoice) { return invoice.status === 'sent' || invoice.status === 'overdue'; });
    var action = reviewStep
      ? '<div class="client-desk-client-action"><p>One deliverable is ready for your approval.</p><button class="btn" type="button" data-action="step-review" data-step="' + escapeHtml(reviewStep.id) + '" data-status="done">Approve ' + escapeHtml(current ? stageDisplayName(current) : 'Deliverable') + '</button><details class="client-desk-more-options"><summary>More options</summary><label class="client-desk-label" for="feedback-' + escapeHtml(reviewStep.id) + '">Request a revision</label><textarea id="feedback-' + escapeHtml(reviewStep.id) + '" data-review-feedback="' + escapeHtml(reviewStep.id) + '" maxlength="1000" placeholder="Describe the change you would like."></textarea><button class="btn ghost" type="button" data-action="step-review" data-step="' + escapeHtml(reviewStep.id) + '" data-status="in_progress">Request revision</button></details></div>'
      : checklistItem
        ? '<div class="client-desk-client-action"><p>' + escapeHtml(checklistItem.title) + '</p><a class="btn" href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="checklist">View requested item</a></div>'
        : pendingQuote
          ? '<div class="client-desk-client-action"><p>A quote is ready for your review.</p><button class="btn" type="button" data-action="accept-quote" data-quote="' + escapeHtml(pendingQuote.id) + '">Approve Quote</button></div>'
          : pendingInvoice
            ? '<div class="client-desk-client-action"><p>An invoice is ready for payment.</p><a class="btn" href="#portal-billing" data-portal-page="billing">View Invoice</a></div>'
            : '<p class="client-desk-client-action">Nothing needed from you right now.</p>';
    var history = events.length
      ? '<details class="client-desk-project-history"><summary>View history</summary><ol>' + events.slice().reverse().map(function (event) {
        return '<li><time datetime="' + escapeHtml(event.created_at) + '">' + escapeHtml(dateLabel(event.created_at)) + '</time><span>' + escapeHtml(clientEventTitle(event)) + '</span></li>';
      }).join('') + '</ol></details>'
      : '<details class="client-desk-project-history"><summary>View history</summary><p class="client-desk-footnote">Project milestones will appear here as work progresses.</p></details>';
    var stageSentence = !stages.length
      ? 'Your project is being prepared.'
      : current
        ? 'Your project is in ' + stageDisplayName(current) + '.'
        : 'Your project stages are complete.';
    var dateMessage = project.preferred_date
      ? 'Requested target date: ' + dateLabel(project.preferred_date)
      : 'Estimated completion: To be confirmed.';
    return '<details class="client-desk-project-section client-desk-client-tracker" data-project-section="deliverables" data-ui-state="project-' + escapeHtml(project.id) + '-deliverables" open><summary>Project Tracker</summary><section class="client-desk-progress-panel" data-portal-section="deliverables" aria-label="Project tracker"><div class="client-desk-client-tracker-summary"><p class="client-desk-tracker-status">' + escapeHtml(stageSentence) + '</p><p><span>Last update:</span> ' + escapeHtml(relativeTime(lastEvent && lastEvent.created_at)) + '</p><p>' + escapeHtml(dateMessage) + '</p>' + transitionMessage + '</div>' + renderStageTracker(project, true) + action + history + '</section></details>';
  }

  function renderStaffTaskTracker(step, project) {
    var statuses = [
      ['not_started', 'Assigned'],
      ['in_progress', 'In Progress'],
      ['in_review', 'Under Review'],
      ['done', 'Approved']
    ];
    var activeIndex = statuses.findIndex(function (entry) { return entry[0] === step.status; });
    var tracker = '<ol class="client-desk-task-tracker" aria-label="Task status">' + statuses.map(function (entry, index) {
      var state = index < activeIndex ? 'completed' : index === activeIndex ? 'current' : 'upcoming';
      return '<li class="is-' + state + '"><span aria-hidden="true">' + (state === 'completed' ? '✓' : state === 'current' ? '●' : '○') + '</span><span>' + entry[1] + '</span></li>';
    }).join('') + '</ol>';
    var nextStatus = step.status === 'not_started' ? 'in_progress' : step.status === 'in_progress' ? 'in_review' : '';
    var nextAction = nextStatus
      ? '<button class="btn" type="button" data-action="step-advance" data-step="' + escapeHtml(step.id) + '" data-status="' + nextStatus + '">Move to Next Step</button>'
      : '<p class="client-desk-footnote">' + (step.status === 'in_review' ? 'This task is awaiting review.' : 'This task has been approved.') + '</p>';
    return '<article class="client-desk-staff-task"><div class="client-desk-staff-task-head"><div><h3>' + escapeHtml(step.title) + (step.is_internal ? ' <span class="client-desk-calendar-task-type">Internal team task</span>' : '') + '</h3><p>' + escapeHtml(project ? project.title : 'Project') + (step.due_at ? ' · Due ' + escapeHtml(dateLabel(step.due_at)) : '') + '</p></div></div>' + tracker + nextAction + '<details class="client-desk-more-options"><summary>Details</summary><p class="client-desk-footnote">Current status: ' + escapeHtml(stepStatusLabel(step.status)) + (step.owner_display_name ? ' · Assigned to ' + escapeHtml(step.owner_display_name) : '') + '</p>' + (step.description ? '<p>' + escapeHtml(step.description) + '</p>' : '') + (step.review_feedback ? '<p>' + escapeHtml(step.review_feedback) + '</p>' : '') + '</details></article>';
  }

  function filteredPipelineProjects() {
    var state = projectPipelineState;
    var query = state.query.trim().toLowerCase();
    var profilesById = Object.create(null);
    (relatedData.profiles || []).concat(relatedData.teamDirectory || []).forEach(function (person) {
      profilesById[person.id] = person;
    });
    var assigneesByProject = Object.create(null);
    (relatedData.teamAssignments || []).forEach(function (assignment) {
      if (!assigneesByProject[assignment.project_id]) assigneesByProject[assignment.project_id] = [];
      assigneesByProject[assignment.project_id].push(assignment.user_id);
    });
    var taskSearchByProject = Object.create(null);
    (relatedData.steps || []).forEach(function (step) {
      taskSearchByProject[step.project_id] = (taskSearchByProject[step.project_id] || '') + ' ' + step.title + ' ' + step.status;
    });
    var projects = projectCache.filter(function (project) {
      if (state.status !== 'all' && project.status !== state.status) return false;
      if (state.category !== 'all' && project.service_category !== state.category) return false;
      var assignees = assigneesByProject[project.id] || [];
      if (state.assignee === 'unassigned' && assignees.length) return false;
      if (state.assignee !== 'all' && state.assignee !== 'unassigned' && assignees.indexOf(state.assignee) === -1) return false;
      if (!query) return true;
      var customer = profilesById[project.customer_id];
      var assignedNames = assignees.map(function (id) {
        var person = profilesById[id];
        return person ? (person.display_name || '') + ' ' + (person.email || '') : '';
      }).join(' ');
      var searchText = [project.title, project.reference, project.service_category, project.status, project.next_action,
        customer && customer.display_name, customer && customer.email, assignedNames, taskSearchByProject[project.id]].join(' ').toLowerCase();
      return searchText.indexOf(query) !== -1;
    });
    var attentionOrder = ['received', 'awaiting_approval', 'awaiting_customer', 'awaiting_payment', 'scoping', 'in_progress', 'review', 'handover', 'paused', 'complete'];
    projects.sort(function (left, right) {
      if (state.sort === 'title') return left.title.localeCompare(right.title);
      if (state.sort === 'oldest') return new Date(left.created_at) - new Date(right.created_at);
      if (state.sort === 'updated') return new Date(right.updated_at) - new Date(left.updated_at);
      return attentionOrder.indexOf(left.status) - attentionOrder.indexOf(right.status)
        || new Date(right.updated_at) - new Date(left.updated_at);
    });
    return projects;
  }

  function renderListPagination(page, pageCount, action, itemLabel) {
    if (pageCount < 2) return '';
    return '<nav class="client-desk-list-pagination" aria-label="' + escapeHtml(itemLabel) + ' pages"><button class="btn ghost" type="button" data-action="' + action + '" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>Previous</button><span>Page ' + page + ' of ' + pageCount + '</span><button class="btn ghost" type="button" data-action="' + action + '" data-page="' + (page + 1) + '"' + (page >= pageCount ? ' disabled' : '') + '>Next</button></nav>';
  }

  function renderProjectPipelineFilters() {
    var statusOptions = statuses.map(function (entry) {
      return '<option value="' + entry[0] + '"' + (projectPipelineState.status === entry[0] ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
    }).join('');
    var categoryOptions = categories.map(function (entry) {
      return '<option value="' + entry[0] + '"' + (projectPipelineState.category === entry[0] ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
    }).join('');
    var assignees = activeProfile.role === 'owner'
      ? '<div class="field"><label class="client-desk-label" for="pipelineAssignee">Project team</label><select id="pipelineAssignee" data-project-filter="assignee"><option value="all">All teams</option><option value="unassigned"' + (projectPipelineState.assignee === 'unassigned' ? ' selected' : '') + '>No staff assigned</option>' + (relatedData.freelancers || []).map(function (person) {
        return '<option value="' + escapeHtml(person.id) + '"' + (projectPipelineState.assignee === person.id ? ' selected' : '') + '>' + escapeHtml(person.display_name || person.email) + '</option>';
      }).join('') + '</select></div>'
      : '';
    return '<div class="client-desk-filter-panel" aria-label="Project pipeline filters"><div class="field"><label class="client-desk-label" for="pipelineStatus">Status</label><select id="pipelineStatus" data-project-filter="status"><option value="all">All statuses</option>' + statusOptions + '</select></div><div class="field"><label class="client-desk-label" for="pipelineCategory">Service</label><select id="pipelineCategory" data-project-filter="category"><option value="all">All services</option>' + categoryOptions + '</select></div>' + assignees + '<div class="field"><label class="client-desk-label" for="pipelineSort">Sort by</label><select id="pipelineSort" data-project-filter="sort"><option value="attention"' + (projectPipelineState.sort === 'attention' ? ' selected' : '') + '>Priority</option><option value="updated"' + (projectPipelineState.sort === 'updated' ? ' selected' : '') + '>Recently updated</option><option value="oldest"' + (projectPipelineState.sort === 'oldest' ? ' selected' : '') + '>Oldest first</option><option value="title"' + (projectPipelineState.sort === 'title' ? ' selected' : '') + '>Project name</option></select></div><button class="btn ghost" type="button" data-action="reset-project-filters">Reset filters</button></div>';
  }

  function renderProjectPipelineViewToggle() {
    if (activeProfile.role !== 'owner') return '';
    return '<div class="client-desk-view-toggle" role="group" aria-label="Project display">' +
      '<span>View</span>' +
      '<button type="button" data-action="project-view" data-view="list" aria-pressed="' + (projectPipelineView === 'list') + '">List</button>' +
      '<button type="button" data-action="project-view" data-view="board" aria-pressed="' + (projectPipelineView === 'board') + '">Board</button>' +
      '</div>';
  }

  function renderProjectPipelineBoard(projects) {
    var columns = statuses.map(function (entry) {
      var projectsInStatus = projects.filter(function (project) { return project.status === entry[0]; });
      if (!projectsInStatus.length) return '';
      var cards = projectsInStatus.map(function (project) {
        var customer = (relatedData.profiles || []).find(function (profile) { return profile.id === project.customer_id; });
        return '<a class="client-desk-board-card" href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '">' +
          '<strong>' + escapeHtml(project.title) + '</strong>' +
          '<span>' + escapeHtml(customer ? customer.display_name || customer.email : 'Client') + '</span>' +
          (project.next_action ? '<small>Next: ' + escapeHtml(project.next_action) + '</small>' : '') +
          '<small>Updated ' + escapeHtml(relativeTime(project.updated_at)) + '</small>' +
          '</a>';
      }).join('');
      return '<section class="client-desk-board-column" aria-label="' + escapeHtml(entry[1] + ', ' + projectsInStatus.length + (projectsInStatus.length === 1 ? ' project' : ' projects')) + '">' +
        '<h3><span>' + escapeHtml(entry[1]) + '</span><strong>' + projectsInStatus.length + '</strong></h3>' + cards + '</section>';
    }).join('');
    return '<div class="client-desk-project-board" role="region" tabindex="0" aria-label="Project board grouped by status">' + columns + '</div>';
  }

  function renderProjectPipelineResults() {
    var matches = filteredPipelineProjects();
    if (activeProfile.role === 'owner' && projectPipelineView === 'board') {
      var boardContent = matches.length
        ? renderProjectPipelineBoard(matches)
        : '<div class="client-desk-empty"><h3>' + (!projectCache.length ? 'No projects yet' : 'No matching projects') + '</h3><p>' + (!projectCache.length ? 'New client requests will appear here for review.' : 'Adjust your search or filters to see more of the pipeline.') + '</p></div>';
      return '<div class="client-desk-list-summary" role="status">Showing ' + matches.length + ' matching projects (' + projectCache.length + ' total), grouped by status</div>' + boardContent;
    }
    var pageCount = Math.max(1, Math.ceil(matches.length / portalListPageSize));
    projectPipelineState.page = Math.min(Math.max(projectPipelineState.page, 1), pageCount);
    var start = (projectPipelineState.page - 1) * portalListPageSize;
    var visible = matches.slice(start, start + portalListPageSize);
    var range = matches.length ? (start + 1) + '-' + Math.min(start + portalListPageSize, matches.length) : '0';
    var content = visible.length
      ? visible.map(renderProject).join('')
      : !projectCache.length
        ? '<div class="client-desk-empty"><h3>' + (activeProfile.role === 'owner' ? 'No projects yet' : 'No active projects') + '</h3><p>' + (activeProfile.role === 'owner' ? 'New client requests will appear here for review.' : 'Submit a project request to start a conversation with FixerCtrl.') + '</p></div>'
        : '<div class="client-desk-empty"><h3>No matching projects</h3><p>Adjust your search or filters to see more of the pipeline.</p></div>';
    return '<div class="client-desk-list-summary" role="status">Showing ' + range + ' of ' + matches.length + ' matching projects (' + projectCache.length + ' total)</div>' + content + renderListPagination(projectPipelineState.page, pageCount, 'project-page', 'Project pipeline');
  }

  function taskQueueAssignee(step, staffById) {
    if (!step.owner_id) return 'Unassigned';
    var person = staffById && staffById[step.owner_id] || (relatedData.freelancers || []).find(function (profile) { return profile.id === step.owner_id; });
    return person ? person.display_name || person.email : step.owner_display_name || 'Assigned staff';
  }

  function taskQueueMatches(step, project, profilesById, staffById, query, start, weekEnd) {
    var state = taskQueueState;
    if (state.status === 'open' && step.status === 'done') return false;
    if (state.status !== 'all' && state.status !== 'open' && step.status !== state.status) return false;
    if (state.assignee === 'unassigned' && step.owner_id) return false;
    if (state.assignee !== 'all' && state.assignee !== 'unassigned' && step.owner_id !== state.assignee) return false;
    var dueDate = step.due_at ? new Date(step.due_at) : null;
    if (!dueDate || Number.isNaN(dueDate.getTime())) {
      if (state.due !== 'all' && state.due !== 'no-date') return false;
    } else {
      if (state.due === 'no-date') return false;
      var dueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
      var today = start.getTime();
      if (state.due === 'overdue' && (step.status === 'done' || dueDay.getTime() >= today)) return false;
      if (state.due === 'today' && (step.status === 'done' || dueDay.getTime() !== today)) return false;
      if (state.due === 'week' && (step.status === 'done' || dueDay.getTime() < today || dueDay.getTime() >= weekEnd.getTime())) return false;
    }
    var customer = project && profilesById[project.customer_id];
    var queryText = [step.title, step.status, taskQueueAssignee(step, staffById), project && project.title, project && project.reference,
      customer && customer.display_name, customer && customer.email, step.due_at].join(' ').toLowerCase();
    return !query || queryText.indexOf(query) !== -1;
  }

  function filteredOwnerTasks() {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    var query = taskQueueState.query.trim().toLowerCase();
    var projectsById = Object.create(null);
    projectCache.forEach(function (project) { projectsById[project.id] = project; });
    var profilesById = Object.create(null);
    (relatedData.profiles || []).forEach(function (profile) { profilesById[profile.id] = profile; });
    var staffById = Object.create(null);
    (relatedData.freelancers || []).forEach(function (profile) { staffById[profile.id] = profile; });
    var tasks = (relatedData.steps || []).filter(function (step) {
      return taskQueueMatches(step, projectsById[step.project_id], profilesById, staffById, query, today, weekEnd);
    });
    tasks.sort(function (left, right) {
      if (taskQueueState.sort === 'title') return left.title.localeCompare(right.title);
      if (taskQueueState.sort === 'updated') return new Date(right.updated_at || 0) - new Date(left.updated_at || 0);
      var leftDue = left.due_at ? new Date(left.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      var rightDue = right.due_at ? new Date(right.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      return leftDue - rightDue;
    });
    return tasks;
  }

  function renderOwnerTaskQueueFilters() {
    var assignees = (relatedData.freelancers || []).map(function (person) {
      return '<option value="' + escapeHtml(person.id) + '"' + (taskQueueState.assignee === person.id ? ' selected' : '') + '>' + escapeHtml(person.display_name || person.email) + '</option>';
    }).join('');
    return '<div class="client-desk-filter-panel" aria-label="Task queue filters"><div class="field"><label class="client-desk-label" for="taskQueueStatus">Task status</label><select id="taskQueueStatus" data-task-filter="status"><option value="open"' + (taskQueueState.status === 'open' ? ' selected' : '') + '>Open tasks</option><option value="all"' + (taskQueueState.status === 'all' ? ' selected' : '') + '>All statuses</option>' + stepStatuses.map(function (entry) {
      return '<option value="' + entry[0] + '"' + (taskQueueState.status === entry[0] ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
    }).join('') + '</select></div><div class="field"><label class="client-desk-label" for="taskQueueAssignee">Assigned to</label><select id="taskQueueAssignee" data-task-filter="assignee"><option value="all">Everyone</option><option value="unassigned"' + (taskQueueState.assignee === 'unassigned' ? ' selected' : '') + '>Unassigned</option>' + assignees + '</select></div><div class="field"><label class="client-desk-label" for="taskQueueDue">Due date</label><select id="taskQueueDue" data-task-filter="due"><option value="all"' + (taskQueueState.due === 'all' ? ' selected' : '') + '>Any date</option><option value="overdue"' + (taskQueueState.due === 'overdue' ? ' selected' : '') + '>Overdue</option><option value="today"' + (taskQueueState.due === 'today' ? ' selected' : '') + '>Due today</option><option value="week"' + (taskQueueState.due === 'week' ? ' selected' : '') + '>Next 7 days</option><option value="no-date"' + (taskQueueState.due === 'no-date' ? ' selected' : '') + '>No due date</option></select></div><div class="field"><label class="client-desk-label" for="taskQueueSort">Sort by</label><select id="taskQueueSort" data-task-filter="sort"><option value="due"' + (taskQueueState.sort === 'due' ? ' selected' : '') + '>Soonest due</option><option value="updated"' + (taskQueueState.sort === 'updated' ? ' selected' : '') + '>Recently updated</option><option value="title"' + (taskQueueState.sort === 'title' ? ' selected' : '') + '>Task name</option></select></div><button class="btn ghost" type="button" data-action="reset-task-filters">Reset filters</button></div>';
  }

  function renderOwnerTaskQueueResults() {
    var matches = filteredOwnerTasks();
    var pageCount = Math.max(1, Math.ceil(matches.length / portalListPageSize));
    taskQueueState.page = Math.min(Math.max(taskQueueState.page, 1), pageCount);
    var start = (taskQueueState.page - 1) * portalListPageSize;
    var visible = matches.slice(start, start + portalListPageSize);
    var content = visible.map(function (step) {
      var project = projectCache.find(function (item) { return item.id === step.project_id; });
      var due = step.due_at ? new Date(step.due_at) : null;
      var dueDay = due && !Number.isNaN(due.getTime()) ? new Date(due.getFullYear(), due.getMonth(), due.getDate()) : null;
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      var dueTone = dueDay && step.status !== 'done' && dueDay < today ? ' is-overdue' : dueDay && step.status !== 'done' && dueDay.getTime() === today.getTime() ? ' is-due-today' : '';
      var dueLabel = dueTone.indexOf('is-overdue') !== -1 ? 'Overdue · ' + dateLabel(step.due_at)
        : dueTone.indexOf('is-due-today') !== -1 ? 'Due today · ' + dateLabel(step.due_at) : dateLabel(step.due_at);
      var projectLabel = project ? project.title : 'Project unavailable';
      var projectLinks = project
        ? '<div class="client-desk-work-item-actions">' + (step.is_internal
          ? '<a class="btn ghost" href="#portal-calendar" data-portal-page="calendar"' + (step.due_at ? ' data-calendar-date="' + escapeHtml(calendarDateKey(new Date(step.due_at))) + '"' : '') + '>Open on calendar</a>'
          : '<a class="btn ghost" href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="steps">Manage task</a>') + '<a href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="messages">Open project messages</a></div>'
        : '';
      var statusControl = '<label class="client-desk-queue-status-control"><span class="client-desk-label">Update status</span><select id="queue-status-' + escapeHtml(step.id) + '" data-action="step-status" data-step="' + escapeHtml(step.id) + '" data-current-status="' + escapeHtml(step.status) + '">' + stepStatuses.map(function (entry) {
        return '<option value="' + entry[0] + '"' + (entry[0] === step.status ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
      }).join('') + '</select></label>';
      return '<article class="client-desk-work-item' + dueTone + '" data-status="' + escapeHtml(step.status) + '"><div class="client-desk-work-item-heading"><div><h3>' + escapeHtml(step.title) + (step.is_internal ? ' <span class="client-desk-calendar-task-type">Internal team task</span>' : '') + '</h3><p>' + escapeHtml(projectLabel) + (project && project.reference ? ' · ' + escapeHtml(project.reference) : '') + '</p></div><span class="client-desk-status" data-status="' + escapeHtml(step.status) + '">' + escapeHtml(stepStatusLabel(step.status)) + '</span></div><div class="client-desk-work-item-meta"><span><strong>Assigned:</strong> ' + escapeHtml(taskQueueAssignee(step)) + '</span><span class="client-desk-task-due' + dueTone + '"><strong>Due:</strong> ' + escapeHtml(dueLabel) + '</span>' + (project && project.next_action ? '<span><strong>Project next step:</strong> ' + escapeHtml(project.next_action) + '</span>' : '') + '</div>' + (step.description ? '<p class="client-desk-work-item-description">' + escapeHtml(step.description) + '</p>' : '') + '<div class="client-desk-work-item-footer">' + statusControl + projectLinks + '</div></article>';
    }).join('');
    if (!content) content = '<div class="client-desk-empty"><h3>No tasks match these filters</h3><p>Try another status, team member, due date, or search term.</p></div>';
    var range = matches.length ? (start + 1) + '-' + Math.min(start + portalListPageSize, matches.length) : '0';
    return '<div class="client-desk-list-summary" role="status">Showing ' + range + ' of ' + matches.length + ' matching tasks (' + (relatedData.steps || []).length + ' total)</div>' + content + renderListPagination(taskQueueState.page, pageCount, 'task-page', 'Task queue');
  }

  function renderOwnerTaskQueue() {
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Work management</p><h2>Task Queue</h2><p class="client-desk-footnote">Find work by project, owner, status, or due date. Update task status here and open the project to change assignments or coordinate with the team.</p></div></div><p class="client-desk-form-status" data-portal-status aria-live="polite"></p>' + renderOwnerTaskQueueFilters() + '<div id="clientDeskTaskResults">' + renderOwnerTaskQueueResults() + '</div>';
  }

  function refreshProjectPipelineResults() {
    var results = portalRoot && portalRoot.querySelector('#clientDeskProjectResults');
    if (results) results.innerHTML = renderProjectPipelineResults();
  }

  function refreshOwnerTaskQueueResults() {
    var results = portalRoot && portalRoot.querySelector('#clientDeskTaskResults');
    if (results) results.innerHTML = renderOwnerTaskQueueResults();
  }

  function refreshTeamDirectoryResults() {
    var results = portalRoot && portalRoot.querySelector('#clientDeskTeamResults');
    if (results) results.innerHTML = renderTeamDirectoryResults();
  }

  function renderFreelancerTaskList() {
    var steps = (relatedData.steps || []).filter(function (step) { return step.owner_id === activeProfile.id; }).slice();
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var endOfWeek = new Date(start);
    endOfWeek.setDate(start.getDate() + 7);
    steps.sort(function (left, right) {
      return (left.due_at ? new Date(left.due_at).getTime() : Number.MAX_SAFE_INTEGER)
        - (right.due_at ? new Date(right.due_at).getTime() : Number.MAX_SAFE_INTEGER);
    });
    var today = steps.filter(function (step) { return step.due_at && new Date(step.due_at) >= start && new Date(step.due_at) < new Date(start.getTime() + 86400000) && step.status !== 'done'; });
    var thisWeek = steps.filter(function (step) { return step.due_at && new Date(step.due_at) >= new Date(start.getTime() + 86400000) && new Date(step.due_at) < endOfWeek && step.status !== 'done'; });
    var later = steps.filter(function (step) { return step.status !== 'done' && (!step.due_at || new Date(step.due_at) >= endOfWeek); });
    var completed = steps.filter(function (step) { return step.status === 'done'; });
    var overdue = steps.filter(function (step) { return step.status !== 'done' && step.due_at && new Date(step.due_at) < start; });
    function renderGroup(title, items) {
      if (!items.length) return '';
      return '<section class="client-desk-task-group"><h3>' + title + '<span>' + items.length + '</span></h3><div>' + items.map(function (step) {
        return renderStaffTaskTracker(step, projectCache.find(function (project) { return project.id === step.project_id; }));
      }).join('') + '</div></section>';
    }
    var underReview = steps.filter(function (step) { return step.status === 'in_review'; }).length;
    var taskCount = today.length;
    var assignedProjectIds = steps.map(function (step) { return step.project_id; });
    var assignedProjects = projectCache.filter(function (project) { return assignedProjectIds.indexOf(project.id) !== -1; });
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Assigned work</p><h2>My Tasks</h2><p class="client-desk-footnote">' + taskCount + ' task' + (taskCount === 1 ? '' : 's') + ' today, ' + underReview + ' under review.</p></div></div><p class="client-desk-form-status" data-portal-status aria-live="polite"></p>' +
      renderGroup('Overdue', overdue) + renderGroup('Today', today) + renderGroup('This Week', thisWeek) + renderGroup('Later', later) + renderGroup('Completed', completed) +
      (!steps.length ? '<div class="client-desk-empty"><h3>No tasks assigned</h3><p>Tasks assigned to you will appear here.</p></div>' : '<p class="client-desk-search-empty" data-task-search-empty hidden>No matching tasks. Try another search.</p>') +
      (assignedProjects.length ? '<details class="client-desk-assigned-projects"><summary>Project Details</summary>' + assignedProjects.map(renderProject).join('') + '</details>' : '');
  }

  function renderProjectProgress(project) {
    if (activeProfile.role === 'customer') return renderClientProjectProgress(project);
    var stages = projectStages(project.id);
    var overview = projectOverview(project);
    var projectFreelancers = (relatedData.teamAssignments || []).filter(function (assignment) {
      return assignment.project_id === project.id;
    }).map(function (assignment) { return assignment.user_id; });
    var stagesMarkup = stages.map(function (stage) {
      var steps = stageSteps(stage.id);
      var percent = stageProgress(stage);
      var stepMarkup = steps.map(function (step) {
        var ownerProfile = step.owner_id && (relatedData.profiles || []).find(function (profile) { return profile.id === step.owner_id; });
        var owner = step.owner_id === activeProfile.id ? 'You' : step.owner_display_name || (ownerProfile && ownerProfile.display_name) || (step.owner_id ? 'Assigned team member' : 'FixerCtrl team');
        var details = owner + (step.due_at ? ' / Due ' + dateLabel(step.due_at) : '') + (step.completed_at ? ' / Completed ' + dateLabel(step.completed_at) : '');
        var staffControls = activeProfile.role === 'owner' || (activeProfile.role === 'freelancer' && step.status !== 'done')
          ? '<label class="client-desk-step-control"><span class="client-desk-label">Update Status</span><select data-action="step-status" data-step="' + escapeHtml(step.id) + '" data-current-status="' + escapeHtml(step.status) + '">' + stepStatuses.filter(function (entry) { return activeProfile.role === 'owner' || entry[0] !== 'done'; }).map(function (entry) {
            return '<option value="' + entry[0] + '" ' + (entry[0] === step.status ? 'selected' : '') + '>' + entry[1] + '</option>';
          }).join('') + '</select></label>'
          : '';
        var assignedFreelancers = projectFreelancers.map(function (userId) {
          return (relatedData.freelancers || []).find(function (profile) { return profile.id === userId; });
        }).filter(Boolean);
        var ownerOptions = assignedFreelancers.map(function (profile) {
          return '<option value="' + escapeHtml(profile.id) + '" ' + (profile.id === step.owner_id ? 'selected' : '') + '>' + escapeHtml(profile.display_name || profile.email) + '</option>';
        }).join('');
        if (step.owner_id && !assignedFreelancers.some(function (profile) { return profile.id === step.owner_id; })) {
          ownerOptions = '<option value="' + escapeHtml(step.owner_id) + '" selected>Reassignment needed</option>' + ownerOptions;
        }
        var ownerControls = activeProfile.role === 'owner'
          ? '<div class="client-desk-step-assignment"><label class="client-desk-step-control"><span class="client-desk-label">Assigned Team Member</span><select data-step-owner="' + escapeHtml(step.id) + '"><option value="">Unassigned</option>' + ownerOptions + '</select></label><label class="client-desk-step-control"><span class="client-desk-label">Due Date</span><input type="date" data-step-due="' + escapeHtml(step.id) + '" value="' + escapeHtml(step.due_at ? new Date(step.due_at).toISOString().slice(0, 10) : '') + '"></label><button class="btn ghost" type="button" data-action="assign-step" data-step="' + escapeHtml(step.id) + '">Save Assignment</button></div>'
          : '';
        var clientReview = activeProfile.role === 'customer' && step.status === 'in_review'
          ? '<div class="client-desk-step-review"><label class="client-desk-label" for="feedback-' + escapeHtml(step.id) + '">Revision notes (optional)</label><textarea id="feedback-' + escapeHtml(step.id) + '" data-review-feedback="' + escapeHtml(step.id) + '" maxlength="1000" placeholder="Describe any changes required before requesting a revision."></textarea><div class="client-desk-owner-tools"><button class="btn" type="button" data-action="step-review" data-step="' + escapeHtml(step.id) + '" data-status="done">Approve deliverable</button><button class="btn ghost" type="button" data-action="step-review" data-step="' + escapeHtml(step.id) + '" data-status="in_progress">Request revision</button></div></div>'
          : '';
        return '<li class="client-desk-step" id="projectStep-' + escapeHtml(step.id) + '" data-step-id="' + escapeHtml(step.id) + '"><div class="client-desk-step-copy"><span class="client-desk-step-state" data-status="' + escapeHtml(step.status) + '">' + escapeHtml(stepStatusLabel(step.status)) + '</span><strong>' + escapeHtml(step.title) + '</strong><small>' + escapeHtml(details) + '</small></div>' + staffControls + ownerControls + clientReview + '</li>';
      }).join('');
      return '<section class="client-desk-stage"><div class="client-desk-stage-head"><div><h3>' + escapeHtml(stage.title) + '</h3><span>' + percent + '% complete</span></div>' + renderProgressBar(percent, stage.title + ' progress') + '</div><ol class="client-desk-steps">' + stepMarkup + '</ol></section>';
    }).join('');
    return '<details class="client-desk-project-section" data-project-section="deliverables" data-ui-state="project-' + escapeHtml(project.id) + '-deliverables" open><summary>Project Timeline &amp; Deliverables</summary><section class="client-desk-progress-panel" data-portal-section="deliverables" aria-label="Deliverables and approvals"><div class="client-desk-project-summary"><div><span class="client-desk-label">Overall Progress</span><strong>' + projectProgress(project.id) + '%</strong>' + renderProgressBar(projectProgress(project.id), 'Overall project progress') + '</div><div><span class="client-desk-label">Next Milestone</span><strong>' + escapeHtml(overview.nextMilestone) + '</strong></div><div><span class="client-desk-label">Next Action for You</span><strong>' + escapeHtml(overview.clientAction) + '</strong></div><div><span class="client-desk-label">Last Update</span><strong>' + escapeHtml(overview.lastEvent ? overview.lastEvent.title : 'No updates yet') + '</strong><small>' + escapeHtml(overview.lastEvent ? dateLabel(overview.lastEvent.created_at) : 'Updates will appear here') + '</small>' + (overview.lastEvent && overview.lastEvent.description ? '<p class="client-desk-footnote">' + escapeHtml(overview.lastEvent.description) + '</p>' : '') + '</div></div><h3>Project Stages</h3>' + (stagesMarkup || '<p class="client-desk-footnote">Project stages will appear here when available.</p>') + '</section></details>';
  }

  function renderTimeline(project) {
    var events = projectEvents(project.id);
    if (!events.length) return '<section data-portal-section="timeline"><h3>Project Timeline</h3><p class="client-desk-footnote">Project updates will appear here as work progresses.</p></section>';
    return '<section data-portal-section="timeline"><h3>Project Timeline</h3><ol class="client-desk-timeline">' + events.map(function (event, index) {
      return '<li class="' + (index === events.length - 1 ? 'is-current' : 'is-done') + '"><strong>' + escapeHtml(event.title) + '</strong><br>' + escapeHtml(event.description || '') + '<br><small>' + escapeHtml(dateLabel(event.created_at)) + '</small></li>';
    }).join('') + '</ol></section>';
  }

  function renderChecklist(project) {
    var items = projectChecklist(project.id);
    if (!items.length) return '<p class="client-desk-footnote">There are no outstanding checklist items.</p>';
    return '<ul class="client-desk-checklist">' + items.map(function (item) {
      var owner = item.owner_kind === 'customer' ? (activeProfile.role === 'freelancer' ? 'Client' : 'You') : 'FixerCtrl';
      var canComplete = activeProfile.role === 'customer' && item.owner_kind === 'customer' && !item.completed_at;
      return '<li><input type="checkbox" data-action="checklist" data-id="' + escapeHtml(item.id) + '" ' + (item.completed_at ? 'checked disabled' : canComplete ? '' : 'disabled') + ' aria-label="' + escapeHtml(owner + ': ' + item.title) + '"><span><strong>' + escapeHtml(owner) + ':</strong> ' + escapeHtml(item.title) + (item.due_at ? '<br><small>Due ' + escapeHtml(dateLabel(item.due_at)) + '</small>' : '') + '</span></li>';
    }).join('') + '</ul>';
  }

  function renderMessages(project) {
    var messages = projectMessages(project.id);
    var previousDay = '';
    var messageItems = messages.length ? messages.map(function (message) {
      var authorProfile = (relatedData.projectMessageAuthors || []).find(function (profile) { return profile.id === message.author_id; });
      var author = 'FixerCtrl';
      if (message.author_id === activeProfile.id) author = activeProfile.role === 'owner' ? 'FixerCtrl' : 'You';
      else if (authorProfile) author = authorProfile.display_name;
      else if (activeProfile.role === 'freelancer') author = 'Project update';
      else if (activeProfile.role === 'owner') author = 'Project participant';
      var own = message.author_id === activeProfile.id;
      var avatarProfile = own ? activeProfile : authorProfile;
      var day = new Date(message.created_at).toLocaleDateString('en-ZA');
      var separator = day === previousDay ? '' : '<li class="client-desk-chat-date"><span>' + escapeHtml(dateLabel(message.created_at)) + '</span></li>';
      previousDay = day;
      var attachments = (relatedData.files || []).filter(function (file) {
        return file.message_id === message.id;
      }).map(function (file) {
        var preview = file.content_type && file.content_type.indexOf('image/') === 0 && file.signed_url
          ? '<img src="' + escapeHtml(file.signed_url) + '" alt="' + escapeHtml(file.file_name) + '" loading="lazy">'
          : '';
        return '<a class="client-desk-chat-attachment" href="' + escapeHtml(file.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + preview + '<span>' + escapeHtml(file.file_name) + '</span></a>';
      }).join('');
      var attachmentMarkup = attachments ? '<div class="client-desk-chat-attachments">' + attachments + '</div>' : '';
      return separator + '<li class="client-desk-chat-message client-desk-project-chat-message' + (own ? ' is-own' : '') + '" data-project-message="' + escapeHtml(message.id) + '">' + renderTeamChatAvatar(avatarProfile, 'FC') + '<div class="client-desk-chat-bubble"><div class="client-desk-chat-meta"><strong>' + escapeHtml(author) + (message.is_internal ? ' · Private note' : '') + '</strong><time datetime="' + escapeHtml(message.created_at) + '">' + escapeHtml(new Intl.DateTimeFormat('en-ZA', { timeStyle: 'short' }).format(new Date(message.created_at))) + '</time></div>' + (message.body ? '<p>' + escapeHtml(message.body) + '</p>' : '') + attachmentMarkup + renderMessageReactions(message.id) + '</div></li>';
    }).join('') : '<li class="client-desk-footnote">No messages have been exchanged yet.</li>';
    return '<ul class="client-desk-message-list client-desk-project-chat">' + messageItems + '</ul>' +
      '<form class="client-desk-message-form" data-action="message" data-project="' + escapeHtml(project.id) + '"><label class="client-desk-label" for="message-' + escapeHtml(project.id) + '">' + (activeProfile.role === 'owner' ? 'Reply to client' : 'Message FixerCtrl') + '</label><textarea id="message-' + escapeHtml(project.id) + '" name="body" maxlength="5000" placeholder="Write a project update or ask a question."></textarea><label class="client-desk-label" for="message-file-' + escapeHtml(project.id) + '">Attach a file (optional; JPG, PNG, WebP, or PDF, up to 10 MB)</label><input id="message-file-' + escapeHtml(project.id) + '" name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf">' + (activeProfile.role === 'owner' ? '<label class="client-desk-checkline"><input name="internal" type="checkbox"><span>Private note (visible to management only)</span></label>' : '') + '<button class="btn" type="submit">Send message</button><p class="client-desk-footnote">Email notifications will be sent when delivery is configured.</p></form>';
  }

  function renderFiles(project) {
    var files = (relatedData.files || []).filter(function (file) { return file.project_id === project.id && !file.message_id; });
    return '<section data-portal-section="files"><div class="client-desk-section-head"><h2>Documents</h2></div>' +
      (files.length ? '<ul class="client-desk-checklist">' + files.map(function (file) {
        return '<li><span aria-hidden="true">FILE</span><span><a href="' + escapeHtml(file.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(file.file_name) + '</a> / ' + escapeHtml(dateLabel(file.created_at)) + (file.is_internal ? ' / PRIVATE' : '') + '</span></li>';
      }).join('') + '</ul>' : '<p class="client-desk-footnote">No documents have been shared yet.</p>') +
      '<form class="client-desk-message-form" data-action="upload" data-project="' + escapeHtml(project.id) + '"><label class="client-desk-label" for="upload-' + escapeHtml(project.id) + '">Upload a document (JPG, PNG, WebP, or PDF; maximum 10 MB)</label><input id="upload-' + escapeHtml(project.id) + '" name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required>' + (activeProfile.role === 'owner' ? '<label class="client-desk-checkline"><input name="internal" type="checkbox"><span>Private document (visible to management only)</span></label>' : '') + '<button class="btn ghost" type="submit">Upload document</button></form></section>';
  }

  function renderInvoices(project) {
    var invoices = projectInvoices(project.id);
    var providers = relatedData.providers || [];
    var paymentGuidance = '<details class="client-desk-payment-guidance"><summary>About invoices and payments</summary><p>Quotes confirm the agreed scope, total, due conditions, and third-party costs. Invoices follow the agreed schedule; project status changes do not initiate payment. Payments are processed by the selected provider, and FixerCtrl does not store card details.</p></details>';
    if (!invoices.length) return '<p class="client-desk-footnote">No invoices currently require payment. Approved pricing and the payment schedule will appear here before payment is requested.</p>' + paymentGuidance;
    return '<div class="client-desk-payment-list">' + invoices.map(function (invoice) {
      var payable = ['sent', 'overdue'].indexOf(invoice.status) !== -1;
      var available = activeProfile.role === 'owner' ? [] : providers.filter(function (provider) { return provider.is_enabled; });
        var emailState = activeProfile.role === 'owner' ? '<p class="client-desk-footnote">Invoice email status: ' + escapeHtml(displayStatus(invoice.email_state)) + ' / scheduled ' + escapeHtml(dateLabel(invoice.email_send_at)) + (invoice.email_last_error ? '<br>' + escapeHtml(invoice.email_last_error) : '') + '</p>' + (invoice.email_state === 'failed' ? '<button class="btn ghost" type="button" data-action="retry-invoice" data-invoice="' + escapeHtml(invoice.id) + '">Retry invoice email</button>' : '') : '';
        return '<div class="client-desk-payment"><div><span class="client-desk-label">' + escapeHtml(invoice.invoice_number || 'Invoice') + ' / ' + escapeHtml(displayStatus(invoice.status, 'invoice')) + '</span><p class="client-desk-money">' + escapeHtml(money(invoice.amount_minor, invoice.currency)) + '</p><p>Due ' + escapeHtml(dateLabel(invoice.due_at)) + (invoice.description ? ' / ' + escapeHtml(invoice.description) : '') + '</p></div>' +
        emailState +
        (payable ? '<div class="client-desk-checkout-options">' + available.map(function (provider) {
          return '<button class="btn ghost" type="button" data-action="pay" data-invoice="' + escapeHtml(invoice.id) + '" data-provider="' + escapeHtml(provider.provider) + '">' + escapeHtml(provider.label) + '</button>';
        }).join('') + '</div>' : '<span class="client-desk-status" data-status="' + escapeHtml(invoice.status) + '">' + escapeHtml(displayStatus(invoice.status, 'invoice')) + (invoice.status === 'scheduled' ? ' / Email ' + escapeHtml(dateLabel(invoice.email_send_at)) : '') + '</span>') +
        (payable && activeProfile.role === 'owner' ? '<form class="client-desk-message-form" data-action="manual-paid" data-invoice="' + escapeHtml(invoice.id) + '"><label class="client-desk-checkline"><input name="verified" type="checkbox" required><span>I have confirmed receipt of this bank transfer.</span></label><button class="btn ghost" type="submit">Record payment</button></form>' : '') + '</div>';
    }).join('') + '</div>' + paymentGuidance;
  }

  function renderQuotes(project) {
    var quotes = projectQuotes(project.id);
    if (!quotes.length) return '<p class="client-desk-footnote">A written quote will appear here before work begins or payment is requested.</p>';
    return quotes.map(function (quote) {
      var accept = quote.status === 'sent';
      return '<article class="client-desk-card"><div class="client-desk-card-meta"><span>Quote v' + escapeHtml(quote.version) + '</span><span class="client-desk-status" data-status="' + escapeHtml(quote.status) + '">' + escapeHtml(displayStatus(quote.status, 'quote')) + '</span></div><p class="client-desk-money">' + escapeHtml(money(quote.total_minor, quote.currency)) + '</p><p><strong>Scope</strong><br>' + escapeHtml(quote.scope) + '</p><p><strong>Deliverables</strong><br>' + escapeHtml(quote.deliverables) + '</p>' + (quote.exclusions ? '<p><strong>Not Included</strong><br>' + escapeHtml(quote.exclusions) + '</p>' : '') + '<p class="client-desk-footnote">Valid until ' + escapeHtml(dateLabel(quote.valid_until)) + '</p>' + (accept ? '<button class="btn" type="button" data-action="accept-quote" data-quote="' + escapeHtml(quote.id) + '">Approve quote</button>' : '') + '</article>';
    }).join('');
  }

  function renderOwnerTools(project) {
    if (activeProfile.role !== 'owner') return '';
    return '<div class="client-desk-card" data-portal-section="management"><h3>Project Management</h3><p class="client-desk-footnote">For a new client request, assign project access under Project Team, then assign each step from Project Timeline &amp; Deliverables.</p><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="status-' + escapeHtml(project.id) + '">Project Status</label><select id="status-' + escapeHtml(project.id) + '" data-action="set-status" data-project="' + escapeHtml(project.id) + '">' + statuses.map(function (entry) { return '<option value="' + entry[0] + '" ' + (project.status === entry[0] ? 'selected' : '') + '>' + entry[1] + '</option>'; }).join('') + '</select></div><div class="field"><label class="client-desk-label" for="next-' + escapeHtml(project.id) + '">Next Action</label><input id="next-' + escapeHtml(project.id) + '" data-action="set-next" data-project="' + escapeHtml(project.id) + '" type="text" maxlength="240" value="' + escapeHtml(project.next_action || '') + '" placeholder="For example: Review the homepage design"></div></div><button class="btn ghost" type="button" data-action="save-project" data-project="' + escapeHtml(project.id) + '">Save project update</button>' +
      '<details><summary>Manage Client Checklist</summary><form class="client-desk-message-form" data-action="checklist-add" data-project="' + escapeHtml(project.id) + '"><label class="client-desk-label">Checklist item</label><input name="title" type="text" required maxlength="240" placeholder="For example: Upload the company logo"><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label">Assigned to</label><select name="owner_kind"><option value="customer">Client</option><option value="owner">FixerCtrl</option></select></div><div class="field"><label class="client-desk-label">Due date (optional)</label><input name="due_at" type="date"></div></div><label class="client-desk-checkline"><input name="internal" type="checkbox"><span>Private management-only item</span></label><button class="btn ghost" type="submit">Add checklist item</button></form></details>' +
      renderQuoteBuilder(project) + '</div>' + renderTeamTools(project);
  }

  function renderTeamTools(project) {
    if (activeProfile.role !== 'owner') return '';
    var freelancers = relatedData.freelancers || [];
    var assignments = (relatedData.teamAssignments || []).filter(function (assignment) { return assignment.project_id === project.id; });
    var assignedIds = assignments.map(function (assignment) { return assignment.user_id; });
    return '<details class="client-desk-card"><summary><strong>Project Team</strong></summary><p class="client-desk-footnote">Assigned staff can view this project, share client-facing updates, and add project files. They cannot view private notes, quotes, or invoices.</p>' +
      (freelancers.length ? '<form class="client-desk-message-form" data-action="team" data-project="' + escapeHtml(project.id) + '"><fieldset><legend class="client-desk-label">Freelancers with access</legend>' + freelancers.map(function (freelancer) {
        var displayName = freelancer.display_name || freelancer.email;
        return '<label class="client-desk-checkline"><input type="checkbox" name="freelancer" value="' + escapeHtml(freelancer.id) + '" ' + (assignedIds.indexOf(freelancer.id) !== -1 ? 'checked' : '') + '><span>' + escapeHtml(displayName) + ' / ' + escapeHtml(freelancer.email) + '</span></label>';
      }).join('') + '</fieldset><button class="btn ghost" type="submit">Save project team</button></form>' : '<p class="client-desk-footnote">No staff accounts are available. Create an account and grant staff access before assigning project work.</p>') + '</details>';
  }

  function renderFreelancerTools(project) {
    if (activeProfile.role !== 'freelancer') return '';
    return '<div class="client-desk-card"><h3>Client Progress Update</h3><p class="client-desk-footnote">Saving a status or next step adds a dated update to the client’s project timeline.</p><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="status-' + escapeHtml(project.id) + '">Project Status</label><select id="status-' + escapeHtml(project.id) + '" data-action="set-status" data-project="' + escapeHtml(project.id) + '">' + statuses.map(function (entry) { return '<option value="' + entry[0] + '" ' + (project.status === entry[0] ? 'selected' : '') + '>' + entry[1] + '</option>'; }).join('') + '</select></div><div class="field"><label class="client-desk-label" for="next-' + escapeHtml(project.id) + '">Next Action</label><input id="next-' + escapeHtml(project.id) + '" data-action="set-next" data-project="' + escapeHtml(project.id) + '" type="text" maxlength="240" value="' + escapeHtml(project.next_action || '') + '" placeholder="For example: Test the updated checkout"></div></div><button class="btn ghost" type="button" data-action="save-project" data-project="' + escapeHtml(project.id) + '">Save progress update</button></div>';
  }

  function projectLastMovement(project) {
    var events = projectEvents(project.id);
    return events.length ? events[events.length - 1].created_at : project.updated_at;
  }

  function projectIsStalled(project) {
    var movedAt = new Date(projectLastMovement(project));
    return !Number.isNaN(movedAt.getTime()) && Date.now() - movedAt.getTime() >= 5 * 86400000;
  }

  function projectStageTitle(project) {
    var current = currentProjectStage(project.id);
    return current ? current.title : projectStages(project.id).length ? 'All stages completed' : 'Stages not available';
  }

  function renderProject(project) {
    var status = statuses.find(function (entry) { return entry[0] === project.status; });
    var freelancer = activeProfile.role === 'freelancer';
    var customer = activeProfile.role === 'customer';
    var stageSummary = customer
      ? 'Current stage: ' + (currentProjectStage(project.id) ? stageDisplayName(currentProjectStage(project.id)) : 'All stages completed')
      : freelancer
        ? 'Assigned project'
        : 'Current stage: ' + projectStageTitle(project);
    var ownerAttention = activeProfile.role === 'owner' && projectIsStalled(project)
      ? '<span class="client-desk-stalled-flag">Stalled · no update in 5 days</span>'
      : '';
    var statusSummary = customer
      ? ''
      : '<span class="client-desk-status" data-status="' + escapeHtml(project.status) + '">' + escapeHtml(status ? status[1] : displayStatus(project.status)) + '</span>';
    var completionSummary = customer
      ? ''
      : '<span class="client-desk-project-percent">' + escapeHtml(stageSummary) + '</span>' + (activeProfile.role === 'owner' ? renderStageTracker(project, false) : '');
    var history = customer
      ? ''
      : '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-timeline"><summary>Timeline &amp; Activity</summary><div><p class="client-desk-footnote">Updated ' + escapeHtml(dateLabel(project.updated_at)) + '</p>' + (project.next_action ? '<div class="client-desk-notice"><div><strong>Next Step</strong><p>' + escapeHtml(project.next_action) + '</p></div></div>' : '') + renderTimeline(project) + '</div></details>';
    var progressContent = customer
      ? renderProjectProgress(project)
      : '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-steps"><summary>Details</summary>' + renderProjectProgress(project) + '</details>';
    return '<details class="client-desk-project" id="clientDeskProject-' + escapeHtml(project.id) + '" data-project-details data-project-id="' + escapeHtml(project.id) + '"><summary><span class="client-desk-project-heading"><span class="client-desk-label">' + escapeHtml(project.reference || project.id.slice(0, 8)) + ' / ' + escapeHtml(project.service_category.replace('_', ' ')) + '</span><strong>' + escapeHtml(project.title) + '</strong><small>' + escapeHtml(stageSummary) + '</small></span><div class="client-desk-project-summary-status">' + statusSummary + ownerAttention + completionSummary + '</div></summary>' +
      '<div class="client-desk-project-body">' + progressContent + history +
      '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-messages"><summary>Messages</summary><section data-portal-section="messages">' + renderMessages(project) + '</section></details>' +
      '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-checklist"><summary>Outstanding Items</summary>' + renderChecklist(project) + '</details><details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-files"><summary>Documents</summary>' + renderFiles(project) + '</details>' +
      (freelancer ? '' : '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-billing"><summary>Quotes, Invoices &amp; Payments</summary><section data-portal-section="billing"><div class="client-desk-section-head"><h2>Quotes</h2></div>' + renderQuotes(project) + '<div class="client-desk-section-head"><h2>Invoices &amp; Payments</h2></div>' + renderInvoices(project) + '</section></details>') +
      (activeProfile.role === 'owner' || freelancer ? '<details class="client-desk-project-section" data-ui-state="project-' + escapeHtml(project.id) + '-management"><summary>Project Management</summary>' + renderOwnerTools(project) + renderFreelancerTools(project) + '</details>' : '') + '</div></details>';
  }

  function filteredTeamProfiles() {
    var query = teamDirectoryState.query.trim().toLowerCase();
    return (relatedData.profiles || []).filter(function (profile) {
      if (['customer', 'freelancer', 'student'].indexOf(profile.role) === -1) return false;
      var approvedRoles = portalMembershipRoles(profile.id);
      var listedRoles = approvedRoles.length ? approvedRoles : [profile.requested_portal_role || profile.role];
      if (teamDirectoryState.role !== 'all' && listedRoles.indexOf(teamDirectoryState.role) === -1) return false;
      var roleText = listedRoles.map(portalRoleLabel).join(' ');
      return !query || ((profile.display_name || '') + ' ' + (profile.email || '') + ' ' + roleText).toLowerCase().indexOf(query) !== -1;
    }).sort(function (left, right) {
      var roleOrder = { freelancer: 0, customer: 1, student: 2 };
      var leftRoles = portalMembershipRoles(left.id);
      var rightRoles = portalMembershipRoles(right.id);
      var leftOrder = leftRoles.length ? Math.min.apply(null, leftRoles.map(function (item) { return roleOrder[item]; })) : roleOrder[left.requested_portal_role || left.role];
      var rightOrder = rightRoles.length ? Math.min.apply(null, rightRoles.map(function (item) { return roleOrder[item]; })) : roleOrder[right.requested_portal_role || right.role];
      return (leftOrder - rightOrder)
        || String(left.display_name || left.email).localeCompare(String(right.display_name || right.email));
    });
  }

  function currentStaffAgreement(profileId) {
    return (relatedData.staffAgreements || []).find(function (agreement) {
      return agreement.profile_id === profileId && agreement.is_current;
    });
  }

  function hasPendingStaffAgreementSignature() {
    var agreement = relatedData.staffAgreement;
    return Boolean(agreement
      && agreement.status === 'pending'
      && new Date(agreement.signature_deadline_at).getTime() > Date.now());
  }

  function latestStaffAgreement(profileId) {
    return (relatedData.staffAgreements || []).find(function (agreement) {
      return agreement.profile_id === profileId;
    });
  }

  function scheduleStaffAgreementExpiry(agreement) {
    window.clearTimeout(staffAgreementExpiryTimer);
    staffAgreementExpiryTimer = null;
    if (!agreement || agreement.status !== 'pending') return;
    var delay = new Date(agreement.signature_deadline_at).getTime() - Date.now();
    if (!Number.isFinite(delay) || delay <= 0) return;
    var profileId = activeProfile.id;
    staffAgreementExpiryTimer = window.setTimeout(function () {
      staffAgreementExpiryTimer = null;
      if (!activeProfile || activeProfile.id !== profileId || activeProfile.role !== 'freelancer') return;
      client.rpc('expire_pending_staff_agreements').then(function (response) {
        if (response.error) throw response.error;
        return loadWorkspace();
      }).catch(function (error) {
        setStatus(error.message || 'The expired agreement status could not be refreshed. Reload the portal.', true);
      });
    }, Math.min(delay + 100, 2147483647));
  }

  function renderAdminStaffAgreement(profile) {
    if (portalMembershipRoles(profile.id).indexOf('freelancer') === -1) return '';
    var agreement = currentStaffAgreement(profile.id);
    var displayedAgreement = agreement || latestStaffAgreement(profile.id);
    if (!profile.portal_access) {
      return '<section class="client-desk-staff-agreement"><strong>Staff agreement</strong><p class="client-desk-footnote">Enable this account’s approved portal access before issuing its signature request.</p></section>';
    }
    var agreementStatus = !agreement ? (displayedAgreement && displayedAgreement.status === 'expired' ? 'Signature expired' : 'No agreement issued')
      : agreement.status === 'signed' ? 'Signed by both parties'
        : hasPendingStaffAgreementSignature() ? 'Awaiting staff signature'
          : 'Signature expired';
    var agreementDetails = displayedAgreement
      ? '<details class="client-desk-staff-agreement-document"><summary>Read agreement v' + displayedAgreement.version + '</summary><p class="client-desk-footnote">' + escapeHtml(displayedAgreement.engagement_type === 'employee' ? 'Employee' : 'Independent contractor') + ' / Counsel review recorded ' + (displayedAgreement.counsel_reviewed ? 'yes' : 'no') + ' / Issued ' + escapeHtml(dateTimeLabel(displayedAgreement.issued_at)) + (displayedAgreement.status === 'pending' ? ' / Sign by ' + escapeHtml(dateTimeLabel(displayedAgreement.signature_deadline_at)) : '') + '</p><p class="client-desk-footnote">Employer signature: ' + escapeHtml(displayedAgreement.employer_signature_name) + ' / ' + escapeHtml(dateTimeLabel(displayedAgreement.employer_signed_at)) + (displayedAgreement.employee_signature_name ? '<br>Staff signature: ' + escapeHtml(displayedAgreement.employee_signature_name) + ' / ' + escapeHtml(dateTimeLabel(displayedAgreement.employee_signed_at)) : '<br>Staff signature: ' + (displayedAgreement.status === 'expired' ? 'expired' : 'pending')) + '</p><pre>' + escapeHtml(displayedAgreement.agreement_text) + '</pre></details>'
      : '';
    var replacementConfirmation = agreement
      ? '<label class="client-desk-checkline"><input type="checkbox" name="confirm_replacement" required><span>Replace the current agreement. Staff portal data access will be blocked until the new version is signed.</span></label>'
      : '';
    return '<section class="client-desk-staff-agreement"><div class="client-desk-section-head"><strong>Staff agreement</strong><span class="client-desk-status">' + agreementStatus + '</span></div>' + agreementDetails +
      '<details class="client-desk-staff-agreement-editor"><summary>' + (agreement ? 'Issue replacement agreement' : 'Prepare agreement for signature') + '</summary><p class="client-desk-footnote">Separate Employee and Independent Contractor agreements are available. Generate and review the complete agreement preview, then obtain South African legal counsel’s approval of that exact version and non-solicitation period before issue. The form records an immutable snapshot; the Admin issuing it also signs for the Employer. When issued, it appears in the Staff member’s onboarding and Documents with a 10-day signing deadline.</p>' +
      '<form class="client-desk-message-form" data-action="issue-staff-agreement" data-profile="' + escapeHtml(profile.id) + '">' +
      '<div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="staffAgreementType-' + escapeHtml(profile.id) + '">Agreement type</label><select id="staffAgreementType-' + escapeHtml(profile.id) + '" name="engagement_type" required><option value="employee">Employee</option><option value="independent_contractor">Independent Contractor</option></select></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementDate-' + escapeHtml(profile.id) + '">Effective date</label><input id="staffAgreementDate-' + escapeHtml(profile.id) + '" name="effective_date" type="date" value="' + escapeHtml(new Date().toISOString().slice(0, 10)) + '" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementWorker-' + escapeHtml(profile.id) + '">Staff member’s full legal name</label><input id="staffAgreementWorker-' + escapeHtml(profile.id) + '" name="worker_legal_name" type="text" maxlength="120" value="' + escapeHtml(profile.display_name || '') + '" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementRole-' + escapeHtml(profile.id) + '">Position or services</label><input id="staffAgreementRole-' + escapeHtml(profile.id) + '" name="job_title" type="text" maxlength="160" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementEmployer-' + escapeHtml(profile.id) + '">Employer legal name</label><input id="staffAgreementEmployer-' + escapeHtml(profile.id) + '" name="employer_legal_name" type="text" maxlength="200" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementRegistration-' + escapeHtml(profile.id) + '">Employer registration number (optional)</label><input id="staffAgreementRegistration-' + escapeHtml(profile.id) + '" name="employer_registration_number" type="text" maxlength="100"></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementAddress-' + escapeHtml(profile.id) + '">Employer business address</label><textarea id="staffAgreementAddress-' + escapeHtml(profile.id) + '" name="employer_address" maxlength="500" required></textarea></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementLocation-' + escapeHtml(profile.id) + '">Work location / remote-work arrangement</label><input id="staffAgreementLocation-' + escapeHtml(profile.id) + '" name="work_location" type="text" maxlength="200" value="Remote, South Africa" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementPay-' + escapeHtml(profile.id) + '">Remuneration or fees (ZAR and terms)</label><textarea id="staffAgreementPay-' + escapeHtml(profile.id) + '" name="remuneration_terms" maxlength="1000" required></textarea></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementFrequency-' + escapeHtml(profile.id) + '">Pay or invoice frequency</label><input id="staffAgreementFrequency-' + escapeHtml(profile.id) + '" name="pay_frequency" type="text" maxlength="80" placeholder="For example: monthly in arrears" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementHours-' + escapeHtml(profile.id) + '">Working hours or delivery schedule</label><textarea id="staffAgreementHours-' + escapeHtml(profile.id) + '" name="working_hours" maxlength="500" required></textarea></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementNotice-' + escapeHtml(profile.id) + '">Notice period and termination terms</label><textarea id="staffAgreementNotice-' + escapeHtml(profile.id) + '" name="notice_period" maxlength="500" required></textarea></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementNonsolicit-' + escapeHtml(profile.id) + '">Non-solicitation period approved by counsel</label><input id="staffAgreementNonsolicit-' + escapeHtml(profile.id) + '" name="non_solicitation_period" type="text" maxlength="120" placeholder="Enter counsel-approved period" required></div>' +
      '<div class="field"><label class="client-desk-label" for="staffAgreementSigner-' + escapeHtml(profile.id) + '">Employer authorized signatory’s full name</label><input id="staffAgreementSigner-' + escapeHtml(profile.id) + '" name="employer_signature_name" type="text" maxlength="120" required></div></div>' +
      replacementConfirmation +
      '<button class="btn ghost" type="button" data-action="preview-staff-agreement">Generate agreement preview</button><details class="client-desk-staff-agreement-document" data-agreement-preview-container><summary>Review the complete agreement text</summary><pre data-agreement-preview>Generate a preview after entering the agreement details.</pre></details>' +
      '<label class="client-desk-checkline"><input type="checkbox" name="counsel_reviewed" required><span>I confirm South African legal counsel reviewed the complete preview for this exact agreement version, including worker classification and the client non-solicitation period.</span></label>' +
      '<label class="client-desk-checkline"><input type="checkbox" name="employer_authority_confirmed" required><span>I am authorized to sign for the employer and electronically sign this agreement on its behalf.</span></label>' +
      '<button class="btn" type="submit">Issue agreement and sign for Employer</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></details></section>';
  }

  function renderStaffAgreementSigningCard(agreement) {
    scheduleStaffAgreementExpiry(agreement);
    return '<section class="client-desk-card client-desk-staff-agreement-sign"><p class="client-desk-kicker">Required before Staff workspace access</p><h2>Review and sign your agreement</h2><p class="client-desk-footnote">' + escapeHtml(agreement.engagement_type === 'employee' ? 'Employee agreement' : 'Independent Contractor agreement') + ' / Version ' + agreement.version + ' / Effective ' + escapeHtml(dateLabel(agreement.effective_date)) + '</p><p class="client-desk-footnote">The Employer’s authorized representative, ' + escapeHtml(agreement.employer_signature_name) + ', electronically signed this version on ' + escapeHtml(dateTimeLabel(agreement.employer_signed_at)) + '. Legal counsel review was recorded before issue. Sign by ' + escapeHtml(dateTimeLabel(agreement.signature_deadline_at)) + ' (10 days after issue).</p><pre class="client-desk-staff-agreement-text">' + escapeHtml(agreement.agreement_text) + '</pre><form class="client-desk-message-form" data-action="sign-staff-agreement" data-agreement="' + escapeHtml(agreement.id) + '"><label class="client-desk-checkline"><input type="checkbox" name="accept" required><span>I have read this agreement, had the opportunity to ask questions and seek independent advice, and agree to its terms.</span></label><div class="field"><label class="client-desk-label" for="staffAgreementSignature">Type your full legal name exactly as shown in the agreement</label><input id="staffAgreementSignature" name="signature_name" type="text" maxlength="120" autocomplete="name" required></div><p class="client-desk-footnote">Submitting records your authenticated account, typed name, acceptance, timestamp, and agreement hash. Staff project data remains blocked until both signatures are recorded.</p><button class="btn" type="submit">Sign agreement and continue</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></section>';
  }

  function renderStaffAgreementDocuments() {
    var agreements = relatedData.staffAgreements || [];
    if (!agreements.length) {
      return '<section class="client-desk-card"><h3>Staff agreement</h3><p>An Admin has not issued an agreement for this account yet. It will appear here and in onboarding as soon as it is issued.</p></section>';
    }
    return agreements.map(function (agreement) {
      var isAwaitingSignature = agreement.status === 'pending'
        && new Date(agreement.signature_deadline_at).getTime() > Date.now();
      if (isAwaitingSignature) return renderStaffAgreementSigningCard(agreement);
      var status = agreement.status === 'signed' ? 'Signed'
        : agreement.status === 'expired' || agreement.status === 'pending' ? 'Expired'
          : agreement.status === 'superseded' ? 'Superseded' : 'Withdrawn';
      var staffSignature = agreement.employee_signature_name
        ? escapeHtml(agreement.employee_signature_name) + ' / ' + escapeHtml(dateTimeLabel(agreement.employee_signed_at))
        : status === 'Expired' ? 'Expired without Staff signature' : 'Not signed';
      return '<details class="client-desk-card client-desk-staff-agreement-document"><summary>' + escapeHtml(agreement.engagement_type === 'employee' ? 'Employee' : 'Independent Contractor') + ' agreement v' + agreement.version + ' / ' + status + '</summary><p class="client-desk-footnote">Issued ' + escapeHtml(dateTimeLabel(agreement.issued_at)) + ' / Employer signature: ' + escapeHtml(agreement.employer_signature_name) + ' / ' + escapeHtml(dateTimeLabel(agreement.employer_signed_at)) + ' / Staff signature: ' + staffSignature + '</p><pre>' + escapeHtml(agreement.agreement_text) + '</pre></details>';
    }).join('');
  }

  function staffDocumentCategoryLabel(category) {
    return {
      bank_account_proof: 'Proof of bank account',
      identity_document: 'Identity document',
      tax_document: 'Tax document',
      other: 'Other important document'
    }[category] || 'Staff document';
  }

  function renderStaffPrivateDocumentsPage() {
    var documents = relatedData.staffDocuments || [];
    if (activeProfile.role === 'owner') {
      return '<section class="client-desk-card"><h3>Private Staff documents</h3><p>Only the Staff member who uploaded a document and Admin/Owner accounts can access these private files.</p>' +
        (documents.length ? '<ul class="client-desk-checklist">' + documents.map(function (file) {
          var profile = (relatedData.profiles || []).find(function (person) { return person.id === file.profile_id; });
          return '<li><span aria-hidden="true">FILE</span><span><strong>' + escapeHtml(profile ? profile.display_name || profile.email : 'Staff member') + '</strong> / ' + escapeHtml(staffDocumentCategoryLabel(file.category)) + ' / <a href="' + escapeHtml(file.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(file.file_name) + '</a> / ' + escapeHtml(dateTimeLabel(file.created_at)) + '</span></li>';
        }).join('') + '</ul>' : '<p class="client-desk-empty">No Staff documents have been uploaded.</p>') + '</section>';
    }
    return '<section class="client-desk-card"><h3>Staff documents</h3><p>Keep important onboarding records here, such as proof of bank account. These private files are visible only to you and Admin/Owner accounts, never to clients or project teammates.</p><form class="client-desk-message-form client-desk-staff-document-form" data-action="staff-document"><div class="client-desk-staff-document-type"><label class="client-desk-label" for="staffDocumentCategory">Document type</label><select class="client-desk-staff-document-select" id="staffDocumentCategory" name="category" required><option value="bank_account_proof">Bank account proof</option><option value="identity_document">ID document</option><option value="tax_document">Tax document</option><option value="other">Other</option></select></div><div class="client-desk-staff-document-file"><label class="client-desk-label" for="staffDocumentFile">Choose a document (JPG, PNG, WebP, or PDF; maximum 10 MB)</label><input id="staffDocumentFile" name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></div><button class="btn ghost" type="submit">Add document</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>' +
      (documents.length ? '<ul class="client-desk-checklist">' + documents.map(function (file) {
        return '<li><span aria-hidden="true">FILE</span><span>' + escapeHtml(staffDocumentCategoryLabel(file.category)) + ' / <a href="' + escapeHtml(file.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(file.file_name) + '</a> / ' + escapeHtml(dateTimeLabel(file.created_at)) + '</span></li>';
      }).join('') + '</ul>' : '<p class="client-desk-empty">No private Staff documents have been added yet. This space is ready whenever you need it.</p>') + '</section>';
  }

  function buildStaffAgreementText(data) {
    var employee = data.engagement_type === 'employee';
    var agreementType = employee ? 'EMPLOYMENT AGREEMENT' : 'INDEPENDENT CONTRACTOR SERVICES AGREEMENT';
    var engagementTerms = employee
      ? 'The Staff Member is engaged as an employee in the position stated in the schedule. The Basic Conditions of Employment Act, Labour Relations Act, applicable employment-equity, occupational-health-and-safety, compensation, unemployment-insurance, tax, and privacy laws apply as relevant. This agreement does not waive statutory minimum rights. Working time, leave, overtime, deductions, benefits, and termination must comply with applicable law; any more favourable mandatory protection prevails over inconsistent wording.'
      : 'The Contractor supplies the services as an independent business and is responsible for its own tax, VAT registration where applicable, insurance, and business expenses unless the schedule expressly says otherwise. The Contractor controls the manner and means of performing the services, subject to agreed deliverables, lawful client requirements, security controls, and deadlines. No employment benefit is created merely by this agreement. The parties must follow the actual working relationship and applicable South African law; this label cannot override the legal classification arising from the facts.';
    var feeTerms = employee
      ? 'The Employer will pay the remuneration stated in the schedule on the stated cycle, subject only to deductions permitted by law. The Employer will provide required employment particulars, maintain required records, and meet applicable statutory obligations.'
      : 'The Employer will pay the fees and approved expenses stated in the schedule against the agreed invoice or milestone process. The Contractor may not incur costs in the Employer’s or a client’s name without prior written approval and has no authority to bind either.';
    return [
      'FIXERCTRL — SOUTH AFRICAN STAFF AGREEMENT',
      agreementType,
      'Template version 1.0. This agreement is issued only after South African legal counsel has reviewed this exact version and schedule. It is not a substitute for individualized legal or tax advice.',
      '',
      '1. PARTIES AND EFFECTIVE DATE',
      'Employer: ' + data.employer_legal_name + (data.employer_registration_number ? ' (registration number ' + data.employer_registration_number + ')' : '') + ', of ' + data.employer_address + '.',
      'Staff Member / Contractor: ' + data.worker_legal_name + '.',
      'Effective date: ' + data.effective_date + '. The Employer and the individual are each a Party and together the Parties.',
      '',
      '2. ENGAGEMENT AND SCOPE',
      engagementTerms,
      'Position or services: ' + data.job_title + '. Work location and remote-work arrangement: ' + data.work_location + '. The individual must perform the agreed work professionally, follow lawful instructions relevant to the engagement, keep accurate work records, promptly raise blockers, and cooperate in reasonable handovers. Changes to scope, authority, deadlines, or material terms require written agreement.',
      '',
      '3. REMUNERATION, TIME, AND EXPENSES',
      feeTerms,
      'Remuneration / fees: ' + data.remuneration_terms + '. Pay or invoice frequency: ' + data.pay_frequency + '. Working hours or delivery schedule: ' + data.working_hours + '. Expense claims require supporting records and prior approval unless applicable law provides otherwise.',
      '',
      '4. CONFIDENTIALITY AND CLIENT NON-DISCLOSURE',
      'The individual must keep confidential and must not publish, disclose, copy, sell, misuse, or make available to any unauthorized person—including a competitor or rival business—any non-public business information, credentials, source code, pricing, plans, security information, client identity or contact details, client communications, project materials, or personal information received through the engagement (Confidential Information). The individual may use Confidential Information only to perform authorized work for the Employer and the relevant client, through approved systems and on a need-to-know basis.',
      'These duties do not apply to information the individual can prove became public without breach, was lawfully known without a duty of confidence, or was independently developed without using Confidential Information. Nothing prohibits a legally protected disclosure, reporting suspected wrongdoing to a competent authority, obtaining confidential legal advice, exercising a non-waivable labour right, or complying with a binding legal order. Where lawful, the individual must give the Employer prompt notice before compelled disclosure and disclose only what is required. Trade secrets and personal information remain protected for as long as the law or their confidential nature requires; other Confidential Information remains protected while it is not public through a lawful source.',
      '',
      '5. POPIA, CLIENT DATA, AND SECURITY',
      'The individual must process personal information only for the stated work purpose, on documented instructions, with minimum necessary access, and in accordance with the Protection of Personal Information Act 4 of 2013 (POPIA), applicable security safeguards, and the Employer’s lawful policies. The individual must not export client data to personal storage, disclose it to a rival, use it for marketing, or submit it to a public or unapproved generative-AI or other third-party service. The individual must use unique credentials, multi-factor authentication where available, approved devices and channels, and promptly report suspected loss, disclosure, unauthorized access, or compromise to the Employer—immediately and no later than 24 hours after becoming aware. The individual must preserve relevant evidence, assist with containment, and return or securely delete data at the Employer’s direction or when access ends. The Employer remains responsible for its own statutory duties, including any required notification to the Information Regulator or affected persons.',
      '',
      '6. CLIENT NON-SOLICITATION AND NON-CIRCUMVENTION',
      'During the engagement and for ' + data.non_solicitation_period + ' after it ends, the individual must not, for competing services, knowingly solicit or induce a client whom the individual materially served or about whom the individual obtained Confidential Information through this engagement to terminate or materially reduce its relationship with the Employer. During the same period, the individual must not use an introduction, opportunity, or confidential client information obtained through the engagement to bypass the Employer and provide competing services directly to that client without the Employer’s prior written consent.',
      'This restriction is limited to clients and opportunities with which the individual had material dealings or about which the individual obtained material Confidential Information. It is not a general prohibition on working in the same industry, using general skill and experience, responding to a genuinely unsolicited approach where lawful, or engaging in general advertising not targeted using Confidential Information. The Parties intend a reasonable, geographically and commercially limited protection of legitimate client relationships, not a restraint broader than permitted by South African law. A court may determine enforceability and sever any unlawful or unreasonable part; legal review is required before issue.',
      '',
      '7. WORK PRODUCT AND INTELLECTUAL PROPERTY',
      'Ownership and licensing of deliverables, source materials, inventions, and other work product created specifically for the engagement must be recorded in the applicable client scope or written project instruction. To the extent legally permitted and subject to applicable payment and client-contract terms, the individual assigns to the Employer the transferable rights in bespoke work product created in performing the agreed work, and will sign reasonable documents to give effect to that allocation. The individual retains pre-existing tools, know-how, and materials identified as background materials; where these are embedded in a deliverable, the individual grants the Employer and its client a perpetual, worldwide, royalty-free licence to use, maintain, modify, and support those embedded materials as part of that deliverable. Nothing transfers rights that cannot lawfully be transferred, and moral rights are dealt with only to the extent allowed by law.',
      '',
      '8. MUTUAL RESPONSIBILITIES AND CLIENT PROTECTION',
      'The individual must treat clients respectfully, make accurate representations, avoid conflicts of interest, keep work and access records, and raise a concern before taking an action that could compromise a client or the Employer. The Employer must provide agreed instructions and access, pay amounts properly due, maintain appropriate access and security controls, and administer this agreement consistently with applicable law. Neither Party may make an unauthorized commitment on behalf of the other or a client. The Parties will cooperate promptly to correct errors and protect clients from avoidable service interruption.',
      '',
      '9. ACCESS, RETURN OF PROPERTY, AND TERMINATION',
      'Notice period and termination terms: ' + data.notice_period + '. On termination or request, the individual must stop using access, return Employer and client property, transfer work in progress and records, and securely delete copies except where retention is legally required. The Employer may suspend access immediately when reasonably needed to protect people, clients, systems, or information, without removing any payment or statutory rights. Clauses concerning confidentiality, personal information, work product, accrued payment, and lawful remedies survive to the extent their purpose requires.',
      '',
      '10. REMEDIES AND DISPUTES',
      'A Party may seek lawful remedies for a proven breach, including appropriate urgent relief where legally available; this agreement creates no automatic penalty or predetermined damages. The Parties will first try in good faith to resolve a dispute through written notice and a meeting. Nothing prevents referral to a competent South African court, labour forum, regulator, or other mandatory dispute process, and no statutory forum or right is waived.',
      '',
      '11. SOUTH AFRICAN LAW AND GENERAL TERMS',
      'This agreement is governed by the laws of the Republic of South Africa. If a term is invalid or unenforceable, it is severed or limited only to the extent necessary, and the remaining terms continue. This document and the written schedule contain the agreement on these subjects and may be changed only by a written record accepted by both Parties. Electronic records and typed-name signatures are intended to record each Party’s assent under applicable electronic-transactions law, subject to any legal formality that cannot be satisfied electronically.',
      '',
      'SCHEDULE OF PARTICULARS',
      'Engagement: ' + (employee ? 'Employee' : 'Independent Contractor') + '.',
      'Role / services: ' + data.job_title + '.',
      'Effective date: ' + data.effective_date + '.',
      'Work location: ' + data.work_location + '.',
      'Remuneration / fees: ' + data.remuneration_terms + '.',
      'Pay / invoice frequency: ' + data.pay_frequency + '.',
      'Hours / delivery schedule: ' + data.working_hours + '.',
      'Notice: ' + data.notice_period + '.',
      'Counsel-approved client non-solicitation period: ' + data.non_solicitation_period + '.',
      '',
      'ELECTRONIC SIGNATURES',
      'Employer authorized representative: ' + data.employer_signature_name + '. The authenticated issuer records this signature and timestamp in the immutable signature record attached to this exact agreement version.',
      'Staff Member / Contractor: The individual’s typed legal name, authenticated account identity, acceptance, and signature timestamp will be recorded against this exact agreement version.',
      'The signed record includes a SHA-256 digest of this agreement text. The digest is an integrity check and does not by itself establish identity or legal validity.'
    ].join('\n');
  }

  function renderStaffAgreementGate() {
    var agreement = relatedData.staffAgreement;
    var expiredAgreement = latestStaffAgreement(activeProfile.id);
    var body = agreement && hasPendingStaffAgreementSignature()
      ? renderStaffAgreementSigningCard(agreement) + '<p class="client-desk-notice"><span>Your agreement is also saved under <a href="#portal-documents" data-portal-page="documents">Documents</a>. The signature window closes 10 days after issue.</span></p>'
      : expiredAgreement && expiredAgreement.status === 'expired'
        ? '<section class="client-desk-card client-desk-staff-agreement-sign"><p class="client-desk-kicker">Staff onboarding</p><h2>Your agreement signature window expired</h2><p>This agreement can no longer be signed. Staff workspace access remains blocked; contact an Admin to request a replacement.</p><p><a class="btn" href="#portal-documents" data-portal-page="documents">Open Documents</a></p></section>'
        : '<section class="client-desk-card client-desk-staff-agreement-sign"><p class="client-desk-kicker">Required before Staff workspace access</p><h2>No agreement has been issued</h2><p>An Admin must prepare and sign an Employee or Independent Contractor agreement for your account. Staff project data stays unavailable until the agreement is issued and you sign it.</p><p class="client-desk-footnote">If you also have approved Client or Student access, use the account menu to switch to that portal. Contact FixerCtrl if you believe this is an error.</p></section>';
    renderShell('<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Staff onboarding</p><h2>Agreement and access</h2><p class="client-desk-footnote">An in-portal alert appears when an Admin issues your agreement. Sign within 10 days to activate Staff access.</p></div></div>' + body + renderStaffAgreementHistory(), activeProfile);
  }

  function renderStaffAgreementHistory() {
    var signedAgreements = (relatedData.staffAgreements || []).filter(function (agreement) {
      return agreement.employee_signature_name && agreement.employee_signed_at;
    });
    if (!signedAgreements.length) return '';
    return '<section class="client-desk-card client-desk-staff-agreement-document"><h3>Your signed Staff agreements</h3>' + signedAgreements.map(function (agreement) {
      var type = agreement.engagement_type === 'employee' ? 'Employee agreement' : 'Independent Contractor agreement';
      var currentLabel = agreement.is_current ? 'Current' : 'Superseded';
      return '<details><summary>' + escapeHtml(type) + ' / version ' + agreement.version + ' / ' + currentLabel + '</summary><p class="client-desk-footnote">Effective ' + escapeHtml(dateLabel(agreement.effective_date)) + '<br>Employer signature: ' + escapeHtml(agreement.employer_signature_name) + ' / ' + escapeHtml(dateTimeLabel(agreement.employer_signed_at)) + '<br>Your signature: ' + escapeHtml(agreement.employee_signature_name) + ' / ' + escapeHtml(dateTimeLabel(agreement.employee_signed_at)) + '<br>SHA-256: ' + escapeHtml(agreement.signed_document_sha256) + '</p><pre>' + escapeHtml(agreement.agreement_text) + '</pre></details>';
    }).join('') + '</section>';
  }

  function renderTeamDirectoryResults() {
    var profiles = filteredTeamProfiles();
    var pageCount = Math.max(1, Math.ceil(profiles.length / portalListPageSize));
    teamDirectoryState.page = Math.min(Math.max(teamDirectoryState.page, 1), pageCount);
    var start = (teamDirectoryState.page - 1) * portalListPageSize;
    var visible = profiles.slice(start, start + portalListPageSize);
    var forms = visible.map(function (profile) {
      var approvedRoles = portalMembershipRoles(profile.id);
      var requestedRole = profile.requested_portal_role ? 'Requested: ' + portalRoleName(profile.requested_portal_role) : 'No portal requested';
      var roleOptions = [['customer', 'Client'], ['freelancer', 'Staff'], ['student', 'Student']].map(function (entry) {
        return '<label class="client-desk-checkline"><input type="checkbox" name="portal_role" value="' + entry[0] + '"' + (approvedRoles.indexOf(entry[0]) !== -1 ? ' checked' : '') + '><span>' + entry[1] + ' Portal</span></label>';
      }).join('');
      var membershipsForm = '<form class="client-desk-account-memberships" data-action="portal-memberships"><input name="user_id" type="hidden" value="' + escapeHtml(profile.id) + '"><fieldset><legend class="client-desk-label">Approved portals</legend>' + roleOptions + '</fieldset><span class="client-desk-footnote">' + escapeHtml(requestedRole) + '</span><button class="btn ghost" type="submit">Save approved portals</button><span class="client-desk-footnote">Disable portal access before removing the final approved portal.</span><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>';
      var accessEnabled = Boolean(profile.portal_access);
      var accessAction = accessEnabled ? 'false' : 'true';
      return '<article class="client-desk-account-record"><div class="client-desk-account-summary"><strong>' + escapeHtml(profile.display_name || profile.email) + '</strong><span class="client-desk-footnote">' + escapeHtml(profile.email) + '</span></div>' + membershipsForm + '<form class="client-desk-account-access" data-action="portal-access"><input name="user_id" type="hidden" value="' + escapeHtml(profile.id) + '"><input name="enabled" type="hidden" value="' + accessAction + '"><div><strong>Portal access</strong><span class="client-desk-footnote">' + (accessEnabled ? 'Enabled' : 'Not enabled') + '</span></div><button class="btn ' + (accessEnabled ? 'ghost client-desk-danger' : '') + '" type="submit"' + (!accessEnabled && !approvedRoles.length ? ' disabled' : '') + '>' + (accessEnabled ? 'Revoke access' : approvedRoles.length ? 'Grant access' : 'Approve a portal first') + '</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>' + renderAdminStaffAgreement(profile) + '</article>';
    }).join('');
    if (!forms) forms = '<p class="client-desk-empty">No accounts match this search and filter.</p>';
    var range = profiles.length ? (start + 1) + '-' + Math.min(start + portalListPageSize, profiles.length) : '0';
    return '<div class="client-desk-list-summary" role="status">Showing ' + range + ' of ' + profiles.length + ' matching accounts (' + (relatedData.profiles || []).filter(function (profile) { return ['customer', 'freelancer', 'student'].indexOf(profile.role) !== -1; }).length + ' total)</div>' + forms + renderListPagination(teamDirectoryState.page, pageCount, 'team-page', 'Team directory');
  }

  function renderFreelancerAccounts() {
    if (activeProfile.role !== 'owner') return '';
    return '<section class="client-desk-card" id="clientDeskTeam" data-portal-section="team"><h3>Account Access</h3><p class="client-desk-footnote">Approve one or more portal roles for each account, then enable portal access. Each person can switch only between approved portals. Staff can view only projects assigned to them.</p><p class="client-desk-form-status" data-portal-status aria-live="polite"></p><div class="client-desk-filter-panel client-desk-team-filter"><div class="field"><label class="client-desk-label" for="teamRoleFilter">Portal</label><select id="teamRoleFilter" data-team-filter="role"><option value="all">All accounts</option><option value="freelancer"' + (teamDirectoryState.role === 'freelancer' ? ' selected' : '') + '>Staff</option><option value="customer"' + (teamDirectoryState.role === 'customer' ? ' selected' : '') + '>Clients</option><option value="student"' + (teamDirectoryState.role === 'student' ? ' selected' : '') + '>Students</option></select></div><button class="btn ghost" type="button" data-action="reset-team-filters">Reset filters</button></div><div id="clientDeskTeamResults">' + renderTeamDirectoryResults() + '</div></section>';
  }

  function renderProfileEditor() {
    var displayName = activeProfile.display_name || '';
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Your account</p><h2>Profile</h2><p class="client-desk-footnote">' + escapeHtml(activeProfile.email) + '</p></div></div>' +
      '<section class="client-desk-card client-desk-profile-card"><h3>Your details</h3><p class="client-desk-footnote">Your name, short bio, and photo appear with your account.</p>' +
      '<form class="client-desk-message-form client-desk-profile-form" data-action="profile"><div class="client-desk-profile-photo-row"><div class="client-desk-profile-photo-preview"><img data-profile-photo alt="Your profile photo" hidden><span data-profile-photo-initials aria-hidden="true">' + escapeHtml(initials(activeProfile)) + '</span></div><div class="field"><label class="client-desk-label" for="profilePhoto">Profile photo</label><input id="profilePhoto" data-profile-photo-input name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small class="client-desk-footnote">Choose a JPEG, PNG, or WebP image up to 5 MB.</small></div></div>' +
      '<div class="field"><label class="client-desk-label" for="profileDisplayName">Name</label><input id="profileDisplayName" name="display_name" type="text" autocomplete="name" maxlength="100" required value="' + escapeHtml(displayName) + '"></div>' +
      '<div class="field"><label class="client-desk-label" for="profileBio">Short bio</label><textarea id="profileBio" name="bio" maxlength="500" rows="4" placeholder="A few words about you (optional)">' + escapeHtml(activeProfile.bio || '') + '</textarea></div>' +
      '<button class="btn" type="submit">Save profile</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></section>';
  }

  function renderAccountDeletion() {
    if (activeProfile.role !== 'customer') return '';
    return '<details class="client-desk-card"><summary><strong>Delete Client Account</strong></summary>' +
      '<p>This permanently removes your sign-in and replaces your name and email with anonymized details. Project history, messages, shared files, quotes, and invoice records are retained for business records, but will no longer be linked to your identity. This cannot be undone.</p>' +
      '<form class="client-desk-message-form" data-action="delete-profile"><div class="field"><label class="client-desk-label" for="deleteAccountPassword">Confirm with your current password</label><input id="deleteAccountPassword" name="password" type="password" autocomplete="current-password" required></div><label class="client-desk-checkline"><input type="checkbox" name="confirm" required><span>I understand that my sign-in will be removed and project records will remain anonymized.</span></label><button class="btn ghost client-desk-danger" type="submit">Delete account</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></details>';
  }

  function renderPendingDeletion() {
    renderShell('<div class="client-desk-notice"><div><strong>Account Removal in Progress</strong><p>Your profile has been anonymized and portal access is disabled. Finish removing the sign-in below. If the operation continues to fail, contact FixerCtrl for assistance.</p>' +
      '<form class="client-desk-message-form" data-action="delete-profile"><div class="field"><label class="client-desk-label" for="finishDeletionPassword">Confirm with your current password</label><input id="finishDeletionPassword" name="password" type="password" autocomplete="current-password" required></div><label class="client-desk-checkline"><input type="checkbox" name="confirm" required><span>Continue removing this sign-in.</span></label><button class="btn ghost client-desk-danger" type="submit">Finish account deletion</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></div></div>', activeProfile);
  }

  function renderPortalAccessPending() {
    var title = activeProfile.role === 'student' ? 'Student access is awaiting approval' : 'Portal access is not enabled';
    renderShell('<section class="client-desk-access-pending"><p class="client-desk-kicker">Account approval</p><h2>' + title + '</h2><p>Your account is signed in, but an Admin must approve at least one portal and enable access before workspace pages are available. A signup request does not grant access.</p><p>If you think this is a mistake, contact FixerCtrl for help.</p><div class="client-desk-access-actions"><a class="btn ghost" href="#/contact">Contact support</a><button class="btn" type="button" data-action="signout">Sign out</button></div></section>', null);
  }

  function renderPaymentSettings() {
    if (activeProfile.role !== 'owner') return '';
    var providers = relatedData.providers || [];
    return '<section class="client-desk-card" id="clientDeskFinance" data-portal-section="finance"><h3>Payment Settings</h3><p class="client-desk-footnote">Payment provider credentials are managed in the secure project settings. Enable a provider here only after its merchant account and server settings are configured.</p><form class="client-desk-message-form" data-action="payment-settings">' +
      providers.map(function (provider) {
        return '<label class="client-desk-checkline"><input type="checkbox" name="provider_' + escapeHtml(provider.provider) + '" ' + (provider.is_enabled ? 'checked' : '') + '><span><strong>' + escapeHtml(provider.label) + '</strong> / ' + (provider.is_enabled ? 'Available to customers' : 'Hidden from customers') + '</span></label>';
      }).join('') +
      '<div class="field"><label class="client-desk-label" for="eftInstructions">Bank transfer instructions (shown to clients)</label><textarea id="eftInstructions" name="eft_instructions" maxlength="1500">' + escapeHtml((providers.find(function (provider) { return provider.provider === 'eft'; }) || {}).public_instructions || '') + '</textarea></div><button class="btn ghost" type="submit">Save payment settings</button></form></section>';
  }

  function renderAutomaticAssignmentSettings() {
    if (activeProfile.role !== 'owner') return '';
    var enabled = Boolean(relatedData.automaticAssignmentEnabled);
    return '<section class="client-desk-card" id="clientDeskManagementSettings" data-portal-section="settings"><h3>Automatic Request Assignment</h3><p>When enabled, client requests that remain unassigned for 24 hours are checked hourly and assigned to a staff member with the fewest open tasks. Ties go to the person assigned least recently. The system assigns the first project step and records the assignment in the activity log. Assignment stays manual by default.</p><form class="client-desk-message-form" data-action="automatic-assignment"><label class="client-desk-checkline"><input type="checkbox" name="enabled" ' + (enabled ? 'checked' : '') + '><span>Enable the 24-hour fair assignment fallback</span></label><p class="client-desk-footnote">' + (enabled ? 'Automatic assignment is enabled.' : 'Automatic assignment is disabled. Supabase scheduled jobs must be available before enabling it.') + '</p><button class="btn ghost" type="submit">Save Assignment Setting</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></section>';
  }

  function localDateTimeInput(value) {
    var date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return '';
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  function announcementStatus(announcement) {
    if (!announcement.is_published) return 'Draft';
    if (new Date(announcement.published_at).getTime() > Date.now()) return 'Scheduled';
    if (announcement.expires_at && new Date(announcement.expires_at).getTime() <= Date.now()) return 'Expired';
    return 'Published';
  }

  function renderAnnouncementManager() {
    if (activeProfile.role !== 'owner') return '';
    var now = localDateTimeInput();
    var announcements = (relatedData.announcements || []).slice().sort(function (left, right) {
      return new Date(right.published_at) - new Date(left.published_at);
    });
    var announcementRows = announcements.length
      ? announcements.map(function (announcement) {
        var href = escapeHtml(announcement.href);
        var external = announcement.href.indexOf('https://') === 0;
        return '<article class="client-desk-card client-desk-announcement-item"><div class="client-desk-announcement-heading"><h3>' + escapeHtml(announcement.title) + '</h3><span class="client-desk-status" data-status="' + announcementStatus(announcement).toLowerCase() + '">' + announcementStatus(announcement) + '</span></div><p>' + escapeHtml(announcement.body) + '</p><p class="client-desk-footnote">' + escapeHtml(announcement.audience === 'both' ? 'Public site and portal' : announcement.audience === 'public' ? 'Public site' : 'Signed-in portal') + ' / Starts ' + escapeHtml(dateTimeLabel(announcement.published_at)) + (announcement.expires_at ? ' / Ends ' + escapeHtml(dateTimeLabel(announcement.expires_at)) : ' / No end date') + '</p><a href="' + href + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>Preview destination: ' + escapeHtml(announcement.link_label) + '</a><div class="client-desk-announcement-actions"><button class="btn ghost" type="button" data-action="edit-announcement" data-announcement="' + escapeHtml(announcement.id) + '">Edit</button><button class="btn ghost" type="button" data-action="toggle-announcement" data-announcement="' + escapeHtml(announcement.id) + '">' + (announcement.is_published ? 'Pause' : 'Publish') + '</button></div></article>';
      }).join('')
      : '<p class="client-desk-empty">No announcements yet. Publish one to welcome visitors or share an update.</p>';
    return '<section class="client-desk-announcements" aria-labelledby="announcements-heading"><div class="client-desk-section-head"><h2 id="announcements-heading">Site Announcements</h2></div><p class="client-desk-footnote">Publish a one-way update or promotion. Visitors see one bubble at a time and can dismiss each announcement; replies stay in the portal or contact channels. Schedule times use your device timezone.</p><details class="client-desk-announcement-editor"><summary>Create or edit an announcement</summary><form class="client-desk-message-form" data-action="announcement"><input type="hidden" name="id"><div class="field"><label class="client-desk-label" for="announcementTitle">Title</label><input id="announcementTitle" name="title" type="text" maxlength="120" required></div><div class="field"><label class="client-desk-label" for="announcementBody">Message</label><textarea id="announcementBody" name="body" maxlength="500" required></textarea></div><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="announcementLinkLabel">Link label</label><input id="announcementLinkLabel" name="link_label" type="text" maxlength="60" required></div><div class="field"><label class="client-desk-label" for="announcementHref">Destination</label><input id="announcementHref" name="href" type="text" maxlength="500" placeholder="#/podcast or https://example.com" required></div><div class="field"><label class="client-desk-label" for="announcementAudience">Show to</label><select id="announcementAudience" name="audience"><option value="both">Public site and portal</option><option value="public">Public site only</option><option value="portal">Signed-in portal only</option></select></div><div class="field"><label class="client-desk-label" for="announcementPublishAt">Publish at</label><input id="announcementPublishAt" name="published_at" type="datetime-local" value="' + now + '" required></div><div class="field"><label class="client-desk-label" for="announcementExpiresAt">Expire at (optional)</label><input id="announcementExpiresAt" name="expires_at" type="datetime-local"></div></div><label class="client-desk-checkline"><input type="checkbox" name="is_published" checked><span>Publish (or schedule) this announcement</span></label><div class="client-desk-announcement-actions"><button class="btn" type="submit">Save announcement</button><button class="btn ghost" type="button" data-action="clear-announcement-form">Start a new announcement</button></div><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></details><div class="client-desk-announcement-list">' + announcementRows + '</div></section>';
  }

  function renderQuoteBuilder(project) {
    return '<details><summary>Prepare Quote and Payment Schedule</summary><form class="client-desk-message-form" data-action="quote" data-project="' + escapeHtml(project.id) + '"><div class="field"><label class="client-desk-label">Scope</label><textarea name="scope" required maxlength="5000"></textarea></div><div class="field"><label class="client-desk-label">Deliverables</label><textarea name="deliverables" required maxlength="3000"></textarea></div><div class="field"><label class="client-desk-label">Exclusions and third-party costs</label><textarea name="exclusions" maxlength="3000"></textarea></div><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label">Quote total (ZAR)</label><input name="total" type="number" min="0.01" step="0.01" required></div><div class="field"><label class="client-desk-label">Quote valid until</label><input name="valid_until" type="date" required></div></div><h4>Payment milestones</h4><div data-milestone-list><div class="client-desk-field-grid" data-milestone-row><div class="field"><label class="client-desk-label">Milestone name</label><input name="milestone_description" required maxlength="240" placeholder="For example: Project deposit"></div><div class="field"><label class="client-desk-label">Amount (ZAR)</label><input name="milestone_amount" type="number" min="0.01" step="0.01" required></div><div class="field"><label class="client-desk-label">Payment due</label><input name="milestone_due" type="date" required></div><div class="field"><label class="client-desk-label">Schedule invoice email</label><input name="milestone_send" type="datetime-local" required></div><button class="btn ghost" type="button" data-action="remove-milestone" aria-label="Remove payment milestone">Remove</button></div></div><button class="btn ghost" type="button" data-action="add-milestone">Add payment milestone</button><label class="client-desk-checkline"><input name="confirm" type="checkbox" required><span>Confirm that the scope, total, dates, and payment milestones are clear and add up to the quoted total.</span></label><button class="btn" type="submit">Send quote for client approval</button></form></details>';
  }

  function queueProgressRefresh() {
    if (!activeProfile) return;
    window.clearTimeout(progressRefreshTimer);
    progressRefreshTimer = window.setTimeout(async function () {
      progressRefreshTimer = null;
      try {
        await loadWorkspace();
      } catch (error) {
        setStatus(error.message || 'Live project updates could not be loaded. Refresh to try again.', true);
      }
    }, 250);
  }

  function subscribeProgressUpdates() {
    if (!client || progressChannel) return;
    progressChannel = client.channel('client-desk-progress')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_steps' }, queueProgressRefresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'project_events' }, queueProgressRefresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'team_messages' }, queueProgressRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_announcements' }, queueProgressRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_payment_disputes' }, queueProgressRefresh)
      .subscribe(function (status) {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setStatus('Live updates are temporarily unavailable. Use Refresh to check for project changes.', true);
        }
      });
    announcementRefreshTimer = window.setInterval(refreshPortalAnnouncements, 120000);
  }

  function unsubscribeProgressUpdates() {
    window.clearTimeout(progressRefreshTimer);
    progressRefreshTimer = null;
    window.clearInterval(announcementRefreshTimer);
    announcementRefreshTimer = null;
    if (client && progressChannel) client.removeChannel(progressChannel);
    progressChannel = null;
  }

  function subscribeProfileAccessUpdates() {
    if (!client || !activeProfile) return;
    if (profileAccessChannel && profileAccessUserId === activeProfile.id) return;
    if (profileAccessChannel) client.removeChannel(profileAccessChannel);
    profileAccessChannel = client.channel('client-profile-access-' + activeProfile.id)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'client_profiles',
        filter: 'id=eq.' + activeProfile.id
      }, function (payload) {
        if (!activeProfile || payload.new.id !== activeProfile.id) return;
        var hadAccess = activeProfile.portal_access === true;
        var previousRole = activeProfile.role;
        activeProfile = Object.assign({}, activeProfile, payload.new);
        updateSiteAccountAvatar({ id: activeProfile.id, email: activeProfile.email }, activeProfile);
        if (activeProfile.portal_access === false) {
          unsubscribeProgressUpdates();
          projectCache = [];
          relatedData = {};
          renderPortalAccessPending();
        } else if ((!hadAccess || previousRole !== activeProfile.role) && activeProfile.portal_access === true) {
          queueProfileAccessRefresh();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'client_profile_portal_memberships',
        filter: 'profile_id=eq.' + activeProfile.id
      }, queueProfileAccessRefresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'client_staff_agreements',
        filter: 'profile_id=eq.' + activeProfile.id
      }, queueProfileAccessRefresh)
      .subscribe(function (status) {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Live portal access updates are temporarily unavailable.');
        }
      });
    profileAccessUserId = activeProfile.id;
  }

  function queueProfileAccessRefresh() {
    if (!client || !activeProfile) return;
    window.clearTimeout(profileAccessRefreshTimer);
    profileAccessRefreshTimer = window.setTimeout(function () {
      profileAccessRefreshTimer = null;
      client.auth.getSession().then(function (response) {
        if (response.error) throw response.error;
        return onSession(response.data.session);
      }).catch(function (error) {
        setStatus(error.message || 'Your updated portal access could not be loaded. Refresh and try again.', true);
      });
    }, 150);
  }

  function unsubscribeProfileAccessUpdates() {
    window.clearTimeout(profileAccessRefreshTimer);
    profileAccessRefreshTimer = null;
    window.clearTimeout(staffAgreementExpiryTimer);
    staffAgreementExpiryTimer = null;
    if (client && profileAccessChannel) client.removeChannel(profileAccessChannel);
    profileAccessChannel = null;
    profileAccessUserId = '';
  }

  async function loadStaffDocuments(profileId) {
    var query = client.from('client_staff_documents')
      .select('id,profile_id,category,storage_path,file_name,content_type,size_bytes,created_at')
      .order('created_at', { ascending: false });
    if (profileId) query = query.eq('profile_id', profileId);
    var result = await query;
    if (result.error) throw result.error;
    relatedData.staffDocuments = result.data || [];
    await Promise.all(relatedData.staffDocuments.map(async function (file) {
      var signed = await client.storage.from('staff-private-documents').createSignedUrl(file.storage_path, 300);
      if (signed.error) throw signed.error;
      file.signed_url = signed.data.signedUrl;
    }));
  }

  async function loadWorkspace() {
    window.clearTimeout(staffAgreementExpiryTimer);
    staffAgreementExpiryTimer = null;
    var profileResult = await client.from('client_profiles').select('id,email,display_name,role,portal_access,bio,profile_photo_path').eq('id', activeProfile.id).single();
    if (profileResult.error) throw profileResult.error;
    activeProfile = Object.assign({}, profileResult.data, { email: activeProfile.email || profileResult.data.email, staffAgreementPending: false });
    updateSiteAccountAvatar({ id: activeProfile.id, email: activeProfile.email }, activeProfile);
    if (activeProfile.role === 'deleted') {
      renderPendingDeletion();
      return;
    }
    var membershipResult = await client.from('client_profile_portal_memberships').select('profile_id,portal_role').eq('profile_id', activeProfile.id);
    if (membershipResult.error) throw membershipResult.error;
    var ownMemberships = membershipResult.data || [];
    relatedData = { portalMemberships: ownMemberships };
    if (!activeProfile.portal_access) {
      projectCache = [];
      renderPortalAccessPending();
      return;
    }
    if (activeProfile.role !== 'owner' && !ownMemberships.some(function (membership) { return membership.portal_role === activeProfile.role; })) {
      projectCache = [];
      renderPortalAccessPending();
      return;
    }
    if (activeProfile.role === 'owner' || activeProfile.role === 'freelancer') {
      var expiryResult = await client.rpc('expire_pending_staff_agreements');
      if (expiryResult.error) throw expiryResult.error;
    }
    if (activeProfile.role === 'freelancer') {
      var staffAgreements = await client.from('client_staff_agreements')
        .select('*')
        .eq('profile_id', activeProfile.id)
        .order('version', { ascending: false });
      if (staffAgreements.error) throw staffAgreements.error;
      relatedData.staffAgreements = staffAgreements.data || [];
      relatedData.staffAgreement = relatedData.staffAgreements.find(function (agreement) { return agreement.is_current; }) || null;
      await loadStaffDocuments(activeProfile.id);
      if (!relatedData.staffAgreement || relatedData.staffAgreement.status !== 'signed') {
        activeProfile.staffAgreementPending = true;
        projectCache = [];
        unsubscribeProgressUpdates();
        renderStaffAgreementGate();
        return;
      }
    }
    if (activeProfile.role === 'student') {
      projectCache = [];
      relatedData = {
        portalMemberships: ownMemberships,
        checklist: [], messages: [], messageReactions: [], teamMessages: [], teamAttachments: [],
        teamMentions: [], paymentDisputes: [], invoices: [], quotes: [], events: [], files: [],
        profiles: [], providers: [], freelancers: [], teamAssignments: [], stages: [], steps: [],
        announcements: [], automaticAssignmentEnabled: false
      };
      var courseResult = await client.from('courses').select('id,slug,title,subtitle,exam_code,access,is_published').eq('is_published', true).limit(20);
      if (courseResult.error) throw courseResult.error;
      relatedData.courses = courseResult.data || [];
      var requestedStudentPage = new URLSearchParams(window.location.search).get('portalPage');
      currentPortalPage = portalPageAllowed(requestedStudentPage, 'student') ? requestedStudentPage : 'dashboard';
      renderDashboard();
      return;
    }
    var requestedPage = new URLSearchParams(window.location.search).get('portalPage');
    currentPortalPage = portalPageAllowed(requestedPage, activeProfile.role) ? requestedPage : 'dashboard';
    var projectResult = await client.from('projects').select('*').order('updated_at', { ascending: false });
    if (projectResult.error) throw projectResult.error;
    projectCache = projectResult.data || [];
    var ids = projectCache.map(function (project) { return project.id; });
    var ownStaffAgreements = relatedData.staffAgreements || [];
    var ownStaffAgreement = relatedData.staffAgreement || null;
    var ownStaffDocuments = relatedData.staffDocuments || [];
    relatedData = { portalMemberships: ownMemberships, staffAgreements: ownStaffAgreements, staffAgreement: ownStaffAgreement, staffDocuments: ownStaffDocuments, checklist: [], messages: [], messageReactions: [], projectMessageAuthors: [], teamMessages: [], teamAttachments: [], teamMentions: [], paymentDisputes: [], invoices: [], quotes: [], events: [], files: [], profiles: [], providers: [], freelancers: [], teamAssignments: [], stages: [], steps: [], announcements: [], automaticAssignmentEnabled: false };
    relatedData.announcements = await queryPortalAnnouncements();
    if (ids.length) {
      var queries = await Promise.all([
        client.from('project_checklist').select('*').in('project_id', ids).order('position'),
        client.from('project_messages').select('*').in('project_id', ids).order('created_at'),
        client.from('invoices').select('*').in('project_id', ids).order('created_at'),
        client.from('quotes').select('*').in('project_id', ids).order('version', { ascending: false }),
        client.from('project_events').select('*').in('project_id', ids).order('created_at'),
        client.from('project_files').select('*').in('project_id', ids).order('created_at'),
        client.from('project_team_members').select('project_id,user_id').in('project_id', ids),
        client.from('project_stages').select('*').in('project_id', ids).order('position'),
        client.from('project_steps').select('*').in('project_id', ids).order('position')
      ]);
      var names = ['checklist', 'messages', 'invoices', 'quotes', 'events', 'files', 'teamAssignments', 'stages', 'steps'];
      queries.forEach(function (result, index) {
        if (result.error) throw result.error;
        relatedData[names[index]] = result.data || [];
      });
      var authorProfiles = await client.rpc('get_project_message_authors', { p_project_ids: ids });
      if (authorProfiles.error) throw authorProfiles.error;
      relatedData.projectMessageAuthors = authorProfiles.data || [];
      var projectMessageIds = relatedData.messages.map(function (message) { return message.id; });
      if (projectMessageIds.length) {
        var reactions = await client.from('project_message_reactions').select('message_id,user_id,emoji').in('message_id', projectMessageIds);
        if (reactions.error) throw reactions.error;
        relatedData.messageReactions = reactions.data || [];
      }
      await Promise.all(relatedData.files.map(async function (file) {
        var signed = await client.storage.from('client-project-files').createSignedUrl(file.storage_path, 300);
        if (signed.error) throw signed.error;
        file.signed_url = signed.data.signedUrl;
      }));
    }
    if (activeProfile.role === 'owner') {
      var profiles = await client.from('client_profiles').select('id,email,display_name,role,portal_access,requested_portal_role,created_at');
      if (profiles.error) throw profiles.error;
      relatedData.profiles = profiles.data || [];
      var memberships = await client.from('client_profile_portal_memberships').select('profile_id,portal_role');
      if (memberships.error) throw memberships.error;
      relatedData.portalMemberships = memberships.data || [];
      var agreements = await client.from('client_staff_agreements').select('*').order('issued_at', { ascending: false });
      if (agreements.error) throw agreements.error;
      relatedData.staffAgreements = agreements.data || [];
      await loadStaffDocuments();
      var signedStaffIds = relatedData.staffAgreements.filter(function (agreement) {
        return agreement.is_current && agreement.status === 'signed';
      }).map(function (agreement) { return agreement.profile_id; });
      relatedData.freelancers = relatedData.profiles.filter(function (profile) {
        return profile.portal_access
          && portalMembershipRoles(profile.id).indexOf('freelancer') !== -1
          && signedStaffIds.indexOf(profile.id) !== -1;
      });
      var setting = await client.from('client_desk_settings').select('automatic_assignment_enabled').eq('setting_key', 'portal').single();
      if (setting.error) throw setting.error;
      relatedData.automaticAssignmentEnabled = setting.data.automatic_assignment_enabled;
    }
    if (activeProfile.role === 'owner' || activeProfile.role === 'freelancer') {
      var directory = await client.rpc('get_team_directory');
      if (directory.error) throw directory.error;
      relatedData.teamDirectory = directory.data || [];
      var teamMessages = await client.from('team_messages').select('id,author_id,recipient_id,author_display_name,body,created_at').order('created_at', { ascending: false }).limit(200);
      if (teamMessages.error) throw teamMessages.error;
      relatedData.teamMessages = (teamMessages.data || []).reverse();
      var mentions = await client.from('team_message_mentions').select('id,message_id,author_display_name,message_preview,created_at,read_at').order('created_at', { ascending: false }).limit(100);
      if (mentions.error) throw mentions.error;
      relatedData.teamMentions = mentions.data || [];
      var disputes = await client.from('staff_payment_disputes').select('*').order('created_at', { ascending: false }).limit(100);
      if (disputes.error) throw disputes.error;
      relatedData.paymentDisputes = disputes.data || [];
      var messageIds = relatedData.teamMessages.map(function (message) { return message.id; });
      if (messageIds.length) {
        var attachments = await client.from('team_message_attachments').select('id,message_id,storage_path,file_name,content_type,size_bytes,expires_at').in('message_id', messageIds).gt('expires_at', new Date().toISOString()).order('created_at');
        if (attachments.error) throw attachments.error;
        relatedData.teamAttachments = attachments.data || [];
        await Promise.all(relatedData.teamAttachments.map(async function (attachment) {
          var remainingSeconds = Math.floor((new Date(attachment.expires_at).getTime() - Date.now()) / 1000);
          if (remainingSeconds < 1) return;
          var signed = await client.storage.from('team-message-attachments').createSignedUrl(attachment.storage_path, Math.min(300, remainingSeconds));
          if (signed.error) throw signed.error;
          attachment.signed_url = signed.data.signedUrl;
        }));
      }
    }
    var providersQuery = client.from('payment_providers').select('provider,label,is_enabled,public_instructions');
    if (activeProfile.role !== 'owner') providersQuery = providersQuery.eq('is_enabled', true);
    var providers = await providersQuery;
    if (!providers.error) relatedData.providers = providers.data || [];
    renderDashboard();
  }

  function currentWeekStart() {
    var start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    return start;
  }

  function staffActivityMetrics(userId) {
    var steps = (relatedData.steps || []).filter(function (step) { return step.owner_id === userId; });
    var completed = steps.filter(function (step) { return step.status === 'done' && step.completed_at; });
    var weekStart = currentWeekStart();
    var completedThisWeek = completed.filter(function (step) { return new Date(step.completed_at) >= weekStart; });
    var tasksWithDueDate = completed.filter(function (step) { return step.due_at; });
    var onTime = tasksWithDueDate.filter(function (step) { return new Date(step.completed_at) <= new Date(step.due_at); });
    return {
      assigned: steps.length,
      open: steps.filter(function (step) { return step.status !== 'done'; }),
      inReview: steps.filter(function (step) { return step.status === 'in_review'; }).length,
      overdue: steps.filter(function (step) { return step.status !== 'done' && step.due_at && new Date(step.due_at) < new Date(); }).length,
      completedThisWeek: completedThisWeek.length,
      onTimeRate: tasksWithDueDate.length ? Math.round(onTime.length / tasksWithDueDate.length * 100) : null,
      revisionFeedback: steps.filter(function (step) { return step.status !== 'done' && Boolean(step.review_feedback); }).length
    };
  }

  function renderPaymentDisputeForm() {
    return '<section class="client-desk-payment-query">' +
      '<div class="client-desk-payment-query-heading"><p class="client-desk-kicker">Payment support</p><h4>Raise a Payment Query</h4><p>Tell management what needs checking. Your query creates a review record; it does not calculate or change pay.</p></div>' +
      '<form class="client-desk-message-form client-desk-payment-query-form" data-action="payment-dispute">' +
      '<fieldset class="client-desk-query-group"><legend>Period covered</legend><p class="client-desk-query-help">Choose the first and last day this query relates to.</p><div class="client-desk-field-grid">' +
      '<div class="field"><label class="client-desk-label" for="dispute-period-start">Start date</label><input id="dispute-period-start" name="period_start" type="date" data-payment-period-start required></div>' +
      '<div class="field"><label class="client-desk-label" for="dispute-period-end">End date</label><input id="dispute-period-end" name="period_end" type="date" data-payment-period-end required></div></div></fieldset>' +
      '<fieldset class="client-desk-query-group"><legend>Payment details <span>Optional</span></legend><div class="client-desk-field-grid">' +
      '<div class="field"><label class="client-desk-label" for="dispute-reference">Payment reference</label><input id="dispute-reference" name="payment_reference" maxlength="120" placeholder="e.g. invoice or transfer reference"><small class="client-desk-query-help">Add a reference if you have one.</small></div>' +
      '<div class="field"><label class="client-desk-label" for="dispute-amount">Amount in question</label><div class="client-desk-currency-input"><span aria-hidden="true">ZAR</span><input id="dispute-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" aria-describedby="dispute-amount-help"></div><small class="client-desk-query-help" id="dispute-amount-help">Enter rand and cents, if known.</small></div></div></fieldset>' +
      '<div class="client-desk-query-details"><label class="client-desk-label" for="dispute-details">What should management review?</label><p class="client-desk-query-help">A short explanation helps us look into the right issue.</p><textarea id="dispute-details" name="issue_details" maxlength="3000" rows="5" placeholder="Describe what seems incorrect or what you need clarified." required></textarea></div>' +
      '<div class="client-desk-query-submit"><span>For management review only.</span><button class="btn" type="submit">Send payment query</button></div>' +
      '<p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></section>';
  }

  function renderPaymentDisputes(owner) {
    var disputes = relatedData.paymentDisputes || [];
    if (!disputes.length) return '<p class="client-desk-empty">There are no payment queries on record.</p>';
    return disputes.map(function (dispute) {
      var staff = (relatedData.profiles || []).find(function (profile) { return profile.id === dispute.employee_id; });
      var displayName = owner ? (staff ? staff.display_name || staff.email : 'Staff member') : 'Your payment query';
      var amount = dispute.amount_claimed_minor == null ? 'Not specified' : escapeHtml(money(dispute.amount_claimed_minor, dispute.currency));
      var resolution = dispute.resolution_note ? '<p><strong>Management note:</strong> ' + escapeHtml(dispute.resolution_note) + '</p>' : '';
      var ownerTools = owner && dispute.status !== 'resolved'
        ? '<form class="client-desk-message-form" data-action="payment-dispute-review" data-dispute="' + escapeHtml(dispute.id) + '"><label class="client-desk-label" for="dispute-note-' + escapeHtml(dispute.id) + '">Management note</label><textarea id="dispute-note-' + escapeHtml(dispute.id) + '" name="resolution_note" maxlength="2000" required></textarea><label class="client-desk-label" for="dispute-status-' + escapeHtml(dispute.id) + '">Update status</label><select id="dispute-status-' + escapeHtml(dispute.id) + '" name="status"><option value="under_review">Under Review</option><option value="resolved">Resolved</option></select><button class="btn ghost" type="submit">Save Review</button></form>'
        : '';
      return '<article class="client-desk-card client-desk-dispute"><div class="client-desk-section-head"><h4>' + escapeHtml(displayName) + '</h4><span class="client-desk-status" data-status="' + escapeHtml(dispute.status) + '">' + escapeHtml(dispute.status === 'under_review' ? 'Under Review' : dispute.status === 'resolved' ? 'Resolved' : 'Open') + '</span></div><p><strong>Payment period:</strong> ' + escapeHtml(dateLabel(dispute.period_start)) + ' – ' + escapeHtml(dateLabel(dispute.period_end)) + '</p><p><strong>Reference:</strong> ' + escapeHtml(dispute.payment_reference || 'Not provided') + ' / <strong>Amount in question:</strong> ' + amount + '</p><p>' + escapeHtml(dispute.issue_details) + '</p>' + resolution + '<p class="client-desk-footnote">Submitted ' + escapeHtml(dateLabel(dispute.created_at)) + (dispute.updated_at !== dispute.created_at ? ' / Updated ' + escapeHtml(dateLabel(dispute.updated_at)) : '') + '</p>' + ownerTools + '</article>';
    }).join('');
  }

  function renderStaffAnalytics() {
    var metrics = staffActivityMetrics(activeProfile.id);
    var activity = (relatedData.events || []).filter(function (item) {
      return item.actor_id === activeProfile.id;
    }).sort(function (left, right) { return new Date(right.created_at) - new Date(left.created_at); }).slice(0, 10);
    var activityMarkup = activity.length
      ? '<ol class="client-desk-timeline">' + activity.map(function (item) {
        return '<li><strong>' + escapeHtml(item.title) + '</strong><br>' + escapeHtml(item.description || '') + '<br><small>' + escapeHtml(dateLabel(item.created_at)) + '</small></li>';
      }).join('') + '</ol>'
      : '<p class="client-desk-footnote">Your project activity will appear here as you update assigned work.</p>';
    var disputeCount = (relatedData.paymentDisputes || []).filter(function (dispute) { return dispute.status !== 'resolved'; }).length;
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Your work and records</p><h2>Performance</h2><p class="client-desk-footnote">A factual summary of assigned steps and recorded project activity. Pay is not calculated in this portal yet.</p></div></div><div class="client-desk-summary-strip"><div><span>Open Tasks</span><strong>' + metrics.open.length + '</strong></div><div><span>Completed This Week</span><strong>' + metrics.completedThisWeek + '</strong></div><div><span>On-Time Rate</span><strong>' + (metrics.onTimeRate == null ? 'Not available' : metrics.onTimeRate + '%') + '</strong></div><div><span>Overdue Tasks</span><strong>' + metrics.overdue + '</strong></div></div><div class="client-desk-performance-records"><section class="client-desk-card"><h3>Your Recorded Activity</h3>' + activityMarkup + '<p class="client-desk-footnote">' + metrics.inReview + ' steps under review / ' + metrics.revisionFeedback + ' active steps with revision feedback.</p></section><section class="client-desk-card"><h3>Payment Queries</h3><p class="client-desk-footnote">' + disputeCount + ' unresolved ' + (disputeCount === 1 ? 'query' : 'queries') + '.</p>' + renderPaymentDisputeForm() + renderPaymentDisputes(false) + '</section></div>';
  }

  function renderManagementAnalytics() {
    var profiles = relatedData.profiles || [];
    var staff = (relatedData.freelancers || []).map(function (profile) {
      return { profile: profile, metrics: staffActivityMetrics(profile.id) };
    }).sort(function (left, right) {
      return right.metrics.completedThisWeek - left.metrics.completedThisWeek
        || (right.metrics.onTimeRate || 0) - (left.metrics.onTimeRate || 0);
    });
    var now = new Date();
    var thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
    var customers = profiles.filter(function (profile) { return profile.role === 'customer'; });
    var newCustomers = customers.filter(function (profile) { return new Date(profile.created_at) >= thirtyDaysAgo; }).length;
    var invoices = relatedData.invoices || [];
    var paid = invoices.filter(function (invoice) { return invoice.status === 'paid'; });
    var outstanding = invoices.filter(function (invoice) { return invoice.status === 'sent' || invoice.status === 'overdue'; });
    function currencyTotals(rows) {
      return rows.reduce(function (totals, invoice) {
        var currency = String(invoice.currency || 'ZAR').toUpperCase();
        totals[currency] = (totals[currency] || 0) + Number(invoice.amount_minor || 0);
        return totals;
      }, {});
    }
    function formatCurrencyTotals(totals) {
      var currencies = Object.keys(totals).sort();
      return currencies.length ? currencies.map(function (currency) { return money(totals[currency], currency); }).join(' / ') : money(0, 'ZAR');
    }
    var paidTotal = currencyTotals(paid);
    var outstandingTotal = currencyTotals(outstanding);
    var quotes = relatedData.quotes || [];
    var pendingQuotes = quotes.filter(function (quote) { return quote.status === 'sent'; }).length;
    var decidedQuotes = quotes.filter(function (quote) { return quote.status === 'accepted' || quote.status === 'declined'; });
    var quoteAcceptance = decidedQuotes.length
      ? Math.round(decidedQuotes.filter(function (quote) { return quote.status === 'accepted'; }).length / decidedQuotes.length * 100)
      : null;
    var weeklyCompletions = (relatedData.steps || []).filter(function (step) {
      return step.status === 'done' && step.completed_at && new Date(step.completed_at) >= currentWeekStart();
    }).length;
    var openSteps = (relatedData.steps || []).filter(function (step) { return step.status !== 'done'; });
    var unassigned = openSteps.filter(function (step) { return !step.owner_id; }).length;
    var overdueInvoices = outstanding.filter(function (invoice) { return invoice.status === 'overdue'; }).length;
    var unresolvedDisputes = (relatedData.paymentDisputes || []).filter(function (dispute) { return dispute.status !== 'resolved'; }).length;
    var leaders = staff.length
      ? '<div class="client-desk-table-wrap"><table class="client-desk-table"><thead><tr><th>Staff Member</th><th>Completed This Week</th><th>On-Time Rate</th><th>Open Tasks</th><th>Overdue</th><th>Payment Queries</th></tr></thead><tbody>' + staff.map(function (entry, index) {
        var unresolved = (relatedData.paymentDisputes || []).filter(function (dispute) { return dispute.employee_id === entry.profile.id && dispute.status !== 'resolved'; }).length;
        return '<tr><td data-label="Staff Member">' + escapeHtml(entry.profile.display_name || entry.profile.email) + (index === 0 && entry.metrics.completedThisWeek > 0 ? '<br><small>Highest completed task count this week</small>' : '') + '</td><td data-label="Completed This Week">' + entry.metrics.completedThisWeek + '</td><td data-label="On-Time Rate">' + (entry.metrics.onTimeRate == null ? 'Not available' : entry.metrics.onTimeRate + '%') + '</td><td data-label="Open Tasks">' + entry.metrics.open.length + '</td><td data-label="Overdue">' + entry.metrics.overdue + '</td><td data-label="Payment Queries">' + unresolved + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="client-desk-empty">No staff members are available for this report.</p>';
    var suggestions = [];
    if (overdueInvoices) suggestions.push(overdueInvoices + ' invoice' + (overdueInvoices === 1 ? ' is' : 's are') + ' overdue. Follow up with the client to protect cash flow.');
    if (pendingQuotes >= 3) suggestions.push(pendingQuotes + ' quotes are awaiting a decision. Schedule follow-ups before increasing advertising spend.');
    if (unassigned >= 3) suggestions.push(unassigned + ' active steps are unassigned. Assign available staff; if this remains the pattern, consider adding freelancer capacity.');
    if (newCustomers < 3) suggestions.push('Only ' + newCustomers + ' new client account' + (newCustomers === 1 ? ' was' : 's were') + ' recorded in the last 30 days. Consider a small, measurable advertising test. Lead sources are not tracked, so compare enquiries and paid invoices manually.');
    if (!suggestions.length) suggestions.push('Current workload and invoice signals are within the configured thresholds. Review these figures weekly.');
    var staffDetails = staff.map(function (entry) {
      var tasks = (relatedData.steps || []).filter(function (step) { return step.owner_id === entry.profile.id; });
      var taskList = tasks.length
        ? '<ul class="client-desk-checklist">' + tasks.map(function (step) {
          var project = projectCache.find(function (item) { return item.id === step.project_id; });
          return '<li><span><strong>' + escapeHtml(step.title) + '</strong><br>' + escapeHtml(project ? project.title : 'Project') + ' / ' + escapeHtml(stepStatusLabel(step.status)) + (step.due_at ? ' / Due ' + escapeHtml(dateLabel(step.due_at)) : '') + '</span></li>';
        }).join('') + '</ul>'
        : '<p class="client-desk-footnote">No project steps are currently assigned.</p>';
      return '<details class="client-desk-card"><summary><strong>' + escapeHtml(entry.profile.display_name || entry.profile.email) + '</strong> / ' + entry.metrics.completedThisWeek + ' completed this week</summary><div class="client-desk-summary-strip"><div><span>Assigned</span><strong>' + entry.metrics.assigned + '</strong></div><div><span>Active</span><strong>' + entry.metrics.open.length + '</strong></div><div><span>Under Review</span><strong>' + entry.metrics.inReview + '</strong></div><div><span>Revision Feedback</span><strong>' + entry.metrics.revisionFeedback + '</strong></div></div>' + taskList + '</details>';
    }).join('');
    var staffRows = '<section class="client-desk-card"><h3>Staff Delivery Activity</h3><p class="client-desk-footnote">Ranked by completed task count this week, then on-time rate across completed assigned tasks. This is a delivery signal, not a complete employee rating or pay calculation.</p>' + leaders + '</section><section class="client-desk-card"><h3>Individual Staff Activity</h3>' + (staffDetails || '<p class="client-desk-footnote">Individual activity will appear when staff are assigned project steps.</p>') + '</section>';
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Business performance</p><h2>Analytics &amp; Reports</h2><p class="client-desk-footnote">Figures are calculated from current project, invoice, quote, and account records. Revenue is not attributed to individual employees.</p></div></div><div class="client-desk-summary-strip"><div><span>Client Accounts</span><strong>' + customers.length + '</strong></div><div><span>New Clients (30 Days)</span><strong>' + newCustomers + '</strong></div><div><span>Tasks Completed This Week</span><strong>' + weeklyCompletions + '</strong></div><div><span>Active Projects</span><strong>' + projectCache.filter(function (project) { return ['complete', 'paused'].indexOf(project.status) === -1; }).length + '</strong></div></div><div class="client-desk-summary-strip"><div><span>Payments Received</span><strong>' + escapeHtml(formatCurrencyTotals(paidTotal)) + '</strong></div><div><span>Outstanding Invoices</span><strong>' + escapeHtml(formatCurrencyTotals(outstandingTotal)) + '</strong></div><div><span>Overdue Invoices</span><strong>' + overdueInvoices + '</strong></div><div><span>Quote Acceptance</span><strong>' + (quoteAcceptance == null ? 'Not available' : quoteAcceptance + '%') + '</strong></div></div><section class="client-desk-card"><h3>Suggested Actions</h3><ul>' + suggestions.map(function (suggestion) { return '<li>' + escapeHtml(suggestion) + '</li>'; }).join('') + '</ul></section>' + staffRows + '<section class="client-desk-card"><h3>Employee Payment Queries</h3><p class="client-desk-footnote">' + unresolvedDisputes + ' unresolved ' + (unresolvedDisputes === 1 ? 'query' : 'queries') + '. Review each claim and record a written decision.</p>' + renderPaymentDisputes(true) + '</section>';
  }

  function renderPipelineStatusOverview() {
    var pipelineStatuses = statuses.filter(function (status) { return status[0] !== 'complete'; });
    var activeCount = projectCache.filter(function (project) { return project.status !== 'complete' && project.status !== 'paused'; }).length;
    return '<details class="client-desk-pipeline-overview" data-ui-state="dashboard-pipeline"><summary><span><strong>Project Pipeline</strong><small>' + activeCount + ' active projects / ' + projectCache.length + ' total</small></span><span class="client-desk-pipeline-toggle"><span class="is-collapsed">View stages</span><span class="is-expanded">Hide stages</span></span></summary><div class="client-desk-pipeline-content"><p class="client-desk-footnote">Select a stage to open its filtered project list.</p><div class="client-desk-pipeline-stages">' + pipelineStatuses.map(function (status) {
      var count = projectCache.filter(function (project) { return project.status === status[0]; }).length;
      return '<a class="client-desk-pipeline-stage" data-status="' + escapeHtml(status[0]) + '" href="#portal-projects" data-portal-page="projects" data-project-status="' + escapeHtml(status[0]) + '"><span>' + escapeHtml(status[1]) + '</span><strong>' + count + '</strong></a>';
    }).join('') + '<a class="client-desk-pipeline-stage is-complete" data-status="complete" href="#portal-projects" data-portal-page="projects" data-project-status="complete"><span>Completed</span><strong>' + projectCache.filter(function (project) { return project.status === 'complete'; }).length + '</strong></a><a class="client-desk-pipeline-open" href="#portal-projects" data-portal-page="projects">Open full project list</a></div></div></details>';
  }

  function renderOwnerWorkloadWidget() {
    var start = new Date();
    start.setHours(0, 0, 0, 0);
    var countsByStaff = Object.create(null);
    (relatedData.steps || []).forEach(function (step) {
      if (!step.owner_id || step.status === 'done') return;
      if (!countsByStaff[step.owner_id]) countsByStaff[step.owner_id] = { tasks: 0, overdue: 0 };
      countsByStaff[step.owner_id].tasks++;
      if (step.due_at) {
        var due = new Date(step.due_at);
        due.setHours(0, 0, 0, 0);
        if (!Number.isNaN(due.getTime()) && due < start) countsByStaff[step.owner_id].overdue++;
      }
    });
    var staffWorkload = (relatedData.freelancers || []).map(function (person) {
      var workload = countsByStaff[person.id] || { tasks: 0, overdue: 0 };
      return { person: person, tasks: workload.tasks, overdue: workload.overdue };
    }).sort(function (left, right) { return right.tasks - left.tasks || left.overdue - right.overdue; });
    var maxTasks = staffWorkload.reduce(function (max, entry) { return Math.max(max, entry.tasks); }, 1);
    var rows = staffWorkload.slice(0, 5).map(function (entry) {
      var name = entry.person.display_name || entry.person.email;
      var width = Math.round(entry.tasks / maxTasks * 100);
      return '<a class="client-desk-workload-row" href="#portal-tasks" data-portal-page="tasks" data-task-assignee="' + escapeHtml(entry.person.id) + '" aria-label="' + escapeHtml(name + ': ' + entry.tasks + ' open tasks, ' + entry.overdue + ' overdue') + '"><span class="client-desk-workload-person"><strong>' + escapeHtml(name) + '</strong><small>' + entry.tasks + ' open' + (entry.overdue ? ' · ' + entry.overdue + ' overdue' : '') + '</small></span><span class="client-desk-workload-track" role="img" aria-label="' + width + '% relative workload"><span style="width:' + width + '%"></span></span></a>';
    }).join('');
    var unassigned = (relatedData.steps || []).filter(function (step) { return !step.owner_id && step.status !== 'done'; }).length;
    var list = rows || '<p class="client-desk-footnote">No staff accounts are available yet.</p>';
    var unassignedLink = '<a class="client-desk-workload-unassigned" href="#portal-tasks" data-portal-page="tasks" data-task-assignee="unassigned"><span>Unassigned work</span><strong>' + unassigned + '</strong></a>';
    return '<section class="client-desk-dashboard-widget client-desk-team-workload" data-dashboard-widget="team-workload"><div class="client-desk-section-head"><div><h2>Team Workload</h2><p class="client-desk-footnote">Open tasks by staff member, with overdue work called out.</p></div><a href="#portal-team" data-portal-page="team">Manage team</a></div>' + list + unassignedLink + '</section>';
  }

  function renderOwnerProgressSnapshot() {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var projectById = Object.create(null);
    projectCache.forEach(function (project) { projectById[project.id] = project; });
    var recentEvents = (relatedData.events || []).filter(function (event) {
      return new Date(event.created_at) >= today && projectById[event.project_id];
    });
    var moved = recentEvents.slice(-3).reverse();
    var movedMarkup = moved.length
      ? '<ul>' + moved.map(function (event) {
        var project = projectById[event.project_id];
        return project ? '<li><strong>' + escapeHtml(project.title) + '</strong> ' + escapeHtml(event.title) + '</li>' : '';
      }).join('') + '</ul>'
      : '<p class="client-desk-footnote">No project updates recorded today.</p>';
    var lastMovementByProject = Object.create(null);
    (relatedData.events || []).forEach(function (event) {
      var timestamp = new Date(event.created_at).getTime();
      if (projectById[event.project_id] && (!lastMovementByProject[event.project_id] || timestamp > lastMovementByProject[event.project_id])) {
        lastMovementByProject[event.project_id] = timestamp;
      }
    });
    var stalledThreshold = Date.now() - 5 * 86400000;
    var stalled = projectCache.filter(function (project) {
      var movedAt = lastMovementByProject[project.id] || new Date(project.updated_at).getTime();
      return !Number.isNaN(movedAt) && movedAt <= stalledThreshold;
    }).slice(0, 5);
    var stalledMarkup = stalled.length
      ? '<ul>' + stalled.map(function (project) {
        var nextStep = (relatedData.steps || []).find(function (step) { return step.project_id === project.id && step.status !== 'done' && step.owner_id; });
        var assignee = nextStep && (relatedData.teamDirectory || []).find(function (person) { return person.id === nextStep.owner_id; });
        var nudge = assignee
          ? '<a href="#portal-communication" data-portal-page="communication" data-open-conversation="' + escapeHtml(assignee.id) + '" data-team-draft="' + escapeHtml('Hi ' + (assignee.display_name || 'there') + ', could you share a brief update on ' + project.title + ' when convenient?') + '">Nudge assignee</a>'
          : '<a href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '">Review project</a>';
        return '<li><span><strong>' + escapeHtml(project.title) + '</strong> · No update in 5 days</span>' + nudge + '</li>';
      }).join('') + '</ul>'
      : '<p class="client-desk-footnote">No projects are currently stalled.</p>';
    return '<section class="client-desk-owner-progress"><div><h2>Moved Today</h2>' + movedMarkup + '</div><div><h2>Stalled</h2>' + stalledMarkup + '</div></section>';
  }

  function networkDomains() {
    return [
      ['1', 'Networking Concepts', '23%'],
      ['2', 'Network Implementation', '20%'],
      ['3', 'Network Operations', '19%'],
      ['4', 'Network Security', '14%'],
      ['5', 'Network Troubleshooting', '24%']
    ];
  }

  function networkCurriculum() {
    return [
      ['1-1', '1', 'Models, encapsulation, and standards', 'Use the OSI and TCP/IP models to explain how application data becomes bits on a link and how each layer contributes its own control information.', 'Trace one web request from application data through transport ports, IP addressing, a link-layer frame, and physical transmission. Encapsulation adds headers as data moves down the stack; receiving devices process those headers in reverse. Models are diagnostic maps, not a guarantee that every vendor implements identical boundaries.', 'Map a DNS query to its application, transport, network, and link-layer responsibilities.', 'When a packet capture shows an Ethernet frame carrying IPv4 and TCP, those are nested layers of the same communication.'],
      ['1-2', '1', 'Network types, topologies, and architectures', 'Compare LAN, WAN, WLAN, PAN, SOHO, campus, data-center, and branch designs, and identify the tradeoffs of common topologies.', 'Star designs simplify endpoint isolation but depend on central devices. Mesh designs add path redundancy at extra cost and complexity. Three-tier campus designs separate access, distribution, and core roles; collapsed-core designs combine layers for smaller environments. Spine-leaf is common where predictable east-west data-center paths matter.', 'Choose the topology for a small branch that needs simple administration and a resilient uplink to headquarters.', 'A star topology with a redundant routed uplink can be a practical branch design; resilience is a property of the links and devices, not just the drawing.'],
      ['1-3', '1', 'Network devices and appliance roles', 'Distinguish forwarding, security, access, and storage devices, including routers, multilayer switches, firewalls, IDS/IPS, proxies, load balancers, APs, controllers, modems, ONTs, and VPN concentrators.', 'A switch forwards frames within a Layer 2 domain; a router forwards IP packets between networks. A firewall enforces traffic policy, while IDS/IPS tools detect or block suspicious activity. Proxies and load balancers mediate application flows. Modems, ONTs, and media converters adapt provider or physical interfaces; they do not replace routing policy.', 'A service is reachable from one VLAN but not another. Which appliance and configuration boundary should be inspected first?', 'Check the Layer 3 gateway and its routing or access-control policy before replacing a device that is already switching local traffic.'],
      ['1-4', '1', 'IPv4 addressing and subnetting', 'Interpret address, prefix, network, host, broadcast, gateway, public/private, loopback, link-local, and multicast roles; calculate subnet boundaries and usable ranges.', 'A prefix length counts network bits; the remaining bits identify host addresses within the subnet. For ordinary IPv4 subnets, calculate the block size from the mask, identify the network and broadcast boundaries, and exclude those two addresses when counting usable hosts. Private ranges are not Internet-routable without translation; 169.254/16 is link-local and often signals missing DHCP configuration.', 'For 192.168.10.45/27, identify the containing block, its network address, broadcast address, and usable range.', 'A /27 has blocks of 32 addresses in the last octet: .32 through .63, with usable host addresses .33 through .62.'],
      ['1-5', '1', 'IPv6 addressing and neighbor discovery', 'Read IPv6 notation and prefixes; recognize global unicast, unique-local, link-local, loopback, multicast, and anycast use.', 'IPv6 compresses consecutive zero groups once with :: and omits leading zeroes inside a group. Link-local addresses support communication on a local link; global unicast addresses are used for routed communication. Neighbor Discovery Protocol (NDP) uses ICMPv6 for address resolution and router discovery, replacing ARP functions without broadcast.', 'A host has a valid IPv6 address but no default route. What network advertisement should you inspect?', 'Check whether a router advertisement supplies the default-router information and prefix settings expected on that link.'],
      ['1-6', '1', 'Ports, transport, and common services', 'Relate TCP and UDP behavior to common services and recognize frequently tested service ports.', 'TCP establishes a connection and provides ordered, acknowledged delivery; UDP has less transport overhead and leaves reliability to the application. Learn the purpose as well as the port: DNS 53, DHCP 67/68, SSH 22, HTTP/HTTPS 80/443, NTP 123, SNMP 161/162, SMTP 25/587, LDAP/LDAPS 389/636, SMB 445, RDP 3389, and common mail retrieval ports 110/143/993/995.', 'A device can reach a server by IP but cannot open its website by name. Which layers and services should be tested separately?', 'Test DNS resolution separately from IP reachability, then verify the web service and its TCP connection on the expected port.'],
      ['1-7', '1', 'Media, connectors, and transceivers', 'Compare twisted-pair copper, coaxial cable, single-mode and multimode fiber, and common copper/fiber connector and transceiver types.', 'Select media for distance, bandwidth, interference, environment, and cost. Copper Ethernet commonly uses twisted pairs and 8P8C connectors; fiber uses connector/transceiver pairs such as LC with SFP-family optics. Single-mode fiber supports longer reaches than multimode; multimode is common for shorter building links. Verify fiber type, wavelength, speed, and optic compatibility at both ends.', 'A new fiber link has no light despite correct switch configuration. Which physical compatibility details should be checked?', 'Match fiber mode, connector cleanliness and type, optic wavelength, speed, and transmit/receive polarity at both endpoints.'],
      ['1-8', '1', 'Cloud, virtualization, and software-defined networking', 'Explain cloud service and deployment models, virtual networks, hypervisors, containers, SDN, NFV, and infrastructure as code.', 'IaaS exposes compute and network building blocks, PaaS provides a managed application platform, and SaaS delivers a finished application. Public, private, hybrid, and community describe deployment approaches. Virtual switches, overlays, VPC/VNet constructs, and network functions implemented in software let teams segment and scale networks without equating a virtual design with automatic security.', 'A team needs isolated cloud subnets connected to its office through an encrypted tunnel. Which design pieces are required?', 'Plan the cloud virtual network, non-overlapping address space, route exchange, access policy, and a site-to-site VPN or private interconnect.'],
      ['2-1', '2', 'Routing, forwarding, and route selection', 'Read routing tables and distinguish connected, static, default, and dynamically learned routes.', 'Routers choose a next hop using the most specific matching prefix, then use route metrics and administrative preference to choose among candidates for that prefix. Static routes are predictable but require maintenance. Dynamic protocols exchange reachability and adapt to topology changes; a default route handles destinations without a more specific match.', 'A router has both a default route and a /24 route for the destination. Which route is selected?', 'The /24 route wins because longest-prefix match selects the most specific destination network.'],
      ['2-2', '2', 'Dynamic routing protocols and redundancy', 'Compare common routing protocol roles and gateway redundancy mechanisms.', 'OSPF is a link-state interior gateway protocol used within an organization; BGP exchanges reachability between autonomous systems and applies policy. EIGRP is an advanced distance-vector protocol associated with Cisco environments. First-hop redundancy protocols such as HSRP and VRRP let hosts use a virtual gateway address that can move between routers after failure.', 'A default gateway fails, but a second router is healthy. What capability keeps clients using the same gateway address?', 'A configured first-hop redundancy group can transfer the virtual gateway role to the standby router.'],
      ['2-3', '2', 'Switching, VLANs, and trunks', 'Configure the concepts behind access ports, VLAN membership, 802.1Q trunks, native VLANs, and inter-VLAN routing.', 'VLANs create separate Layer 2 broadcast domains. Access ports normally carry one client VLAN; trunks carry multiple VLANs between devices using tags. Hosts in different VLANs need a Layer 3 gateway, such as a router or multilayer switch. Ensure both sides agree on VLAN membership, allowed VLANs, and native VLAN settings.', 'A workstation can communicate within its VLAN but not with a printer in another VLAN. What function is required?', 'Inter-VLAN routing must exist, and its gateway policy must permit the required traffic.'],
      ['2-4', '2', 'Loop prevention, link aggregation, and QoS', 'Explain the purpose of STP-family protocols, redundant links, link aggregation, and quality-of-service policies.', 'Redundant Layer 2 links can create broadcast storms and unstable MAC learning. Spanning Tree Protocol blocks selected paths to maintain a loop-free topology while preserving a backup. Link aggregation combines compatible parallel links into one logical connection for capacity and resilience; both endpoints must agree on member links and settings. QoS classifies or marks traffic so time-sensitive flows can receive appropriate treatment during congestion; it does not create additional bandwidth.', 'Voice calls break up when a link is congested. What should the technician inspect besides raw link capacity?', 'Verify queueing and QoS classification across the path, and confirm voice traffic markings are trusted and preserved where intended.'],
      ['2-5', '2', 'Wireless standards, bands, and channels', 'Compare Wi-Fi generations, frequency bands, channel widths, channel reuse, MIMO, OFDMA, and roaming behavior.', '2.4 GHz generally reaches farther but has fewer non-overlapping channel choices; 5 and 6 GHz can offer more capacity with different range and device-support tradeoffs. Wider channels can raise peak throughput while increasing interference risk. Wi-Fi 6/6E adds efficiency features such as OFDMA; Wi-Fi 7 adds multi-link capabilities. Plan channels, power, and overlap for the client density and environment.', 'Many nearby access points overlap on the same channel and users report poor throughput. What should a wireless survey guide?', 'Use a site survey and channel plan to reduce co-channel interference while maintaining coverage and roaming overlap.'],
      ['2-6', '2', 'Wireless deployment and security configuration', 'Plan access points, antennas, controllers, SSIDs, authentication, encryption, guest access, and roaming.', 'Place APs based on coverage and capacity rather than convenience alone. Directional antennas shape coverage; omnidirectional antennas radiate broadly. Separate guest and internal access, select supported WPA2/WPA3 modes, prefer enterprise authentication when centrally managed, and validate client compatibility before retiring older security modes.', 'Guests need Internet access but must not reach staff workstations. How should the SSID be connected?', 'Place guest clients in a separate VLAN or equivalent segment and apply gateway/firewall policy that allows Internet access but denies internal networks.'],
      ['2-7', '2', 'WAN, Internet, and provider connectivity', 'Recognize common WAN access approaches, provider handoffs, VPNs, and service demarcation responsibilities.', 'Provider services may arrive over fiber, cable, DSL, cellular, or dedicated circuits. Identify the demarcation point, handoff type, bandwidth, service-level commitments, and ownership boundary before troubleshooting. Site-to-site VPNs encrypt routed traffic over an untrusted underlay; private circuits change the transport path but do not remove the need for security controls.', 'A branch circuit is down and local switching is healthy. What evidence helps distinguish provider trouble from an internal edge fault?', 'Check interface state, handoff and power, edge-router logs, circuit identifiers, and whether the fault is at or beyond the provider demarcation.'],
      ['2-8', '2', 'Physical installation and structured cabling', 'Plan racks, patch panels, MDF/IDF locations, cable pathways, labeling, power, grounding, and environmental conditions.', 'Use structured cabling so permanent runs terminate at documented patch panels and are not improvised device-to-device links. Keep copper within its rated channel length and route it away from interference sources. Provide rack airflow, secure equipment, redundant power where required, UPS capacity, grounding, and clear labels at both ends.', 'A closet switch repeatedly shuts down during warm afternoons. Which installation conditions should be checked?', 'Inspect cooling and airflow, blocked vents, ambient temperature, dust, rack loading, and the room’s power and UPS status.'],
      ['3-1', '3', 'Network documentation and asset management', 'Maintain useful physical and logical diagrams, inventories, IP address records, circuit details, and configuration references.', 'Documentation should answer who owns a device, where it is, what it connects to, which addresses and services it uses, and how to recover it. Keep diagrams and IPAM current through approved change processes. Protect configuration backups because they may reveal credentials, topology, or security policy.', 'A technician cannot identify which switch port serves a classroom during an outage. Which records prevent repeat delays?', 'Keep port maps, physical/logical diagrams, labels, and asset ownership records synchronized with verified changes.'],
      ['3-2', '3', 'Monitoring, telemetry, and baselines', 'Select monitoring methods including SNMP, syslog, flow records, packet capture, APIs, and threshold-based alerts.', 'A baseline records normal utilization, latency, error rates, and availability so deviations have context. SNMPv3 provides authenticated and encrypted management where supported. Syslog centralizes event messages; flow telemetry summarizes conversations; packet capture reveals protocol exchanges. Tune alerts to useful thresholds and protect the management plane.', 'Traffic doubled after a maintenance window, but users see no issue. How can monitoring tell whether this is abnormal?', 'Compare interface and flow measurements to an established time-aware baseline and validate service impact before escalating.'],
      ['3-3', '3', 'Configuration, change, and lifecycle management', 'Apply configuration control, change planning, maintenance windows, rollback plans, firmware management, and end-of-life tracking.', 'Record the intended change, risk, affected services, approvals, validation criteria, and rollback steps before implementation. Back up the current configuration and make one controlled change at a time when practical. Track firmware vulnerabilities and device end-of-support dates so technical debt does not become an outage or security gap.', 'A routing change caused loss of a remote site. What preparation makes recovery controlled?', 'Use the approved rollback plan, restore the known-good configuration, verify routes and reachability, and record the outcome.'],
      ['3-4', '3', 'High availability, resilience, and recovery', 'Compare redundancy, failover, load balancing, backup strategies, disaster recovery, RTO, and RPO.', 'Redundant links, power, devices, and paths reduce single points of failure only when failure domains and failover behavior are tested. Load balancing distributes work; it does not itself guarantee application recovery. RTO is the target time to restore service; RPO is the acceptable data-loss interval. Keep offline or protected configuration backups and rehearse recovery steps.', 'A service can tolerate only five minutes of lost configuration changes and must return within one hour. Which recovery targets are being stated?', 'The one-hour restoration target is the RTO; the five-minute acceptable loss interval is the RPO.'],
      ['3-5', '3', 'Core network services: DNS, DHCP, NTP, and AAA', 'Explain how DNS, DHCP, NTP, directory, and authentication/authorization/accounting services support network operation.', 'DNS maps names to records; DHCP leases addresses and options; NTP aligns clocks for logs and authentication; AAA centralizes access decisions and accounting. Check the client’s actual server, scope, lease, resolver, and time source rather than assuming a service is healthy because its server responds to ping. Redundant service instances should have tested, consistent configuration.', 'New clients receive addresses but cannot resolve names, while existing clients work. What service data narrows the cause?', 'Inspect DHCP-provided DNS options and leases, then query the configured resolver for the affected records.'],
      ['3-6', '3', 'Remote access and management planes', 'Secure administrative and user access using VPN types, SSH, RDP, out-of-band access, and least-privilege management networks.', 'A remote-access VPN connects an individual client; a site-to-site VPN links routed networks. Encrypt management sessions with SSH or protected web interfaces, restrict them to authorized source networks, and use strong authentication. Out-of-band management uses a separate path that can remain available when production networking fails; protect it as sensitive infrastructure.', 'Administrators need device access during an outage of the production WAN. What should be designed in advance?', 'Provide tested out-of-band management with separate access controls, protected credentials, and documented escalation procedures.'],
      ['3-7', '3', 'Policies, service levels, and operational procedures', 'Use acceptable-use, access, incident, backup, maintenance, and escalation policies alongside service-level targets.', 'Policies define approved behavior and ownership; procedures make recurring work repeatable. SLAs describe measurable service expectations such as availability or response time, while internal operational targets guide teams. Keep escalation contacts and maintenance communications current, and document exceptions rather than silently bypassing policy.', 'A circuit repeatedly misses its contracted availability target. What operational records support escalation?', 'Compare timestamped monitoring, incident records, outage duration, and the provider’s agreed SLA measurement rules.'],
      ['4-1', '4', 'Security principles and network boundaries', 'Apply confidentiality, integrity, availability, least privilege, defense in depth, and segmentation to network design.', 'Network location alone is not proof of trust. Define boundaries for users, servers, management, guests, and sensitive systems, then permit only necessary flows. Use defense in depth so an access control, endpoint control, and monitoring layer do not all depend on the same assumption. Align controls with data classification and applicable policy.', 'A compromised guest device should not be able to scan internal servers. Which design principle limits its reach?', 'Segmentation with default-deny policy limits the guest device to explicitly permitted destinations.'],
      ['4-2', '4', 'Common network attacks and indicators', 'Recognize network-focused threats such as rogue DHCP servers, rogue or evil-twin APs, ARP/DNS spoofing, VLAN hopping, MAC flooding, on-path attacks, and denial of service.', 'Understand the attacker’s goal and the evidence a technician may see: unexpected MAC movement, duplicate address warnings, suspicious DNS answers, unauthorized DHCP offers, authentication failures, unusual broadcast volume, or traffic spikes from a denial-of-service attempt. A symptom is not proof of compromise; preserve relevant logs and follow the incident process before making disruptive changes.', 'Users connect to a look-alike wireless network and receive an unexpected captive portal. Which threat should be considered?', 'An evil-twin access point may be impersonating a trusted SSID; verify AP identity and report it through incident response.'],
      ['4-3', '4', 'Secure protocols and cryptography in transit', 'Choose protected management and application protocols and explain the limits of encryption and certificates.', 'Prefer HTTPS, SSH, SFTP, SNMPv3, and protected mail or directory protocols over plaintext alternatives. TLS protects data in transit when certificates, names, trust chains, and cipher settings are validated. Encryption does not correct weak authorization or compromised endpoints. Retire insecure protocols where possible and monitor necessary exceptions.', 'A browser shows a certificate-name mismatch on an internal service. What is the safe next step?', 'Validate the service name and certificate chain with the service owner; do not train users to bypass certificate validation.'],
      ['4-4', '4', 'Access control, identity, and NAC', 'Use authentication, authorization, accounting, MFA, 802.1X, RADIUS, certificates, and network access control in a layered design.', 'Authentication verifies identity; authorization determines allowed actions; accounting records activity. 802.1X can gate wired or wireless access through an authenticator and an authentication server such as RADIUS. MFA reduces risk from stolen passwords, while NAC can apply posture-based access. Plan guest and failure behavior so controls do not create an unsafe bypass.', 'A user authenticates successfully but cannot reach a required server. Which AAA stage determines the permitted access?', 'Authorization controls which resources that authenticated identity is allowed to use.'],
      ['4-5', '4', 'Hardening, filtering, and secure segmentation', 'Harden infrastructure with ACLs, firewall policies, port security, secure defaults, patching, disabled unused interfaces, and protected management access.', 'Use explicit rules with documented owners and review dates. Limit management to trusted paths, replace default credentials, update firmware, disable unused services and ports, and log security-relevant decisions. VLAN separation is not a security boundary by itself: enforce policy at a routed firewall or equivalent control point and test both allowed and denied flows.', 'A new server VLAN exists but clients from every department can still connect to it. What additional control is needed?', 'Apply and validate Layer 3 access policy or firewall rules; creating a VLAN alone does not restrict routed traffic.'],
      ['5-1', '5', 'Troubleshooting method and evidence', 'Use a repeatable workflow: identify symptoms, establish a theory, test it, plan a fix, implement or escalate, verify, and document.', 'Start with scope, affected users, timing, recent changes, and business impact. Separate observed facts from assumptions; test the simplest likely cause without increasing risk. If evidence disproves a theory, revise it. Obtain approvals for disruptive actions, define success criteria, verify end-to-end function, and record the final state.', 'One floor lost connectivity shortly after a switch change. What information should be gathered before changing more settings?', 'Identify the affected VLANs and ports, compare them with unaffected areas, review the change and logs, and test a specific theory.'],
      ['5-2', '5', 'Troubleshooting tools and command line', 'Choose tools to inspect addressing, reachability, paths, name resolution, routes, sockets, wireless conditions, cabling, and packet behavior.', 'Use ipconfig/ifconfig/ip for interface settings, ping for permitted ICMP reachability, traceroute for hop behavior, dig/nslookup for DNS, route/ip route for local routes, and ss/netstat for sockets. Cable testers validate physical wiring; Wi-Fi analyzers show channel conditions; protocol analyzers inspect authorized captures. A failed ping alone does not prove a service is down.', 'A host can reach a service by IP but not by hostname. Which focused test separates name resolution from routing?', 'Query the configured DNS resolver with dig or nslookup and compare its answer with the expected record.'],
      ['5-3', '5', 'Physical and interface faults', 'Diagnose media, connector, transceiver, power, PoE, duplex, speed, interface-state, and signal-quality problems.', 'Check link lights and administrative/operational state, then inspect error counters, negotiated speed and duplex, cable type and termination, optic compatibility, and PoE budget. Rising CRC errors can indicate physical-layer problems; a down interface may be disabled, disconnected, or unsupported. Change one variable at a time and verify counters after the fix.', 'A link is up but CRC errors rise rapidly after a cable replacement. What should be inspected?', 'Check cable category and termination, connector condition, interference, transceiver compatibility, and both endpoint counters.'],
      ['5-4', '5', 'Switching and VLAN symptoms', 'Isolate wrong VLAN assignment, trunk mismatches, spanning-tree behavior, loops, port-security actions, and MAC-table problems.', 'Compare an affected port with a known-good port, including access VLAN, trunk allowed list, native VLAN, port state, and authentication policy. A broadcast storm or flapping MAC may point to a Layer 2 loop or unstable path. Inspect spanning-tree events before disabling protections that prevent loops.', 'One phone and workstation on a shared port have network access, but the phone has no voice service. What should be checked?', 'Verify the voice VLAN, LLDP/CDP negotiation as applicable, trunk or access-port configuration, and the phone’s DHCP scope.'],
      ['5-5', '5', 'Routing and addressing symptoms', 'Troubleshoot duplicate addresses, wrong masks, missing gateways, route selection, ACLs, and asymmetric paths.', 'Compare the host address, prefix, gateway, DNS settings, and lease with a working peer. Follow the route table and longest-prefix match at each Layer 3 hop. Confirm return routes as well as forward routes; asymmetric routing and stateful filters can break otherwise valid flows. Avoid changing a subnet before checking for overlap and DHCP scope errors.', 'A host reaches same-subnet devices but cannot reach another subnet. What local settings are the first checks?', 'Verify the host prefix and default gateway, then test gateway reachability and inspect the router’s route and policy.'],
      ['5-6', '5', 'DNS, DHCP, and service failures', 'Distinguish address-assignment, name-resolution, time, and application-service failures using targeted evidence.', 'A DHCP pool can be exhausted even while the server is online; inspect scope utilization, relay configuration, VLAN reachability, and lease state. DNS may fail due to stale records, wrong resolvers, delegation, or blocked queries. Confirm the application port and server listener after basic IP reachability; do not infer service health from a successful ping.', 'New devices fail to obtain an address on one VLAN while existing devices continue working. What should be checked?', 'Inspect that VLAN’s DHCP scope, relay/helper address, trunk path, pool capacity, and server logs.'],
      ['5-7', '5', 'Performance, congestion, and packet loss', 'Investigate throughput, latency, jitter, errors, utilization, congestion, MTU mismatch, and packet loss with baselines and measurements.', 'Measure from more than one point and compare wired versus wireless, local versus remote, and peak versus quiet periods. Interface drops and queue depth suggest congestion; high latency may be introduced at a specific hop or service. MTU mismatch can cause selective failures, especially when larger packets or tunnels are involved. Avoid changing speed settings without confirming both endpoints.', 'Small requests work but large transfers stall across a VPN. Which network property deserves focused testing?', 'Check path MTU and fragmentation behavior along the tunnel, alongside packet loss and interface counters.'],
      ['5-8', '5', 'Wireless and security symptom triage', 'Separate coverage, interference, capacity, authentication, roaming, and security-policy causes of wireless failure.', 'Map symptoms to location, device type, band, SSID, and time. Weak signal suggests coverage or client placement; strong signal with poor service may indicate interference, contention, or upstream faults. Authentication failures call for identity and RADIUS evidence. Confirm the AP is authorized before connecting users to an unfamiliar network.', 'Only older 2.4 GHz devices disconnect near a busy microwave area while wired users are unaffected. What is a likely line of inquiry?', 'Investigate 2.4 GHz interference and channel utilization, then test a planned channel or band change.']
    ];
  }

  function stopProtocolExplorer() {
    if (studentCourseState.explorerTimer) window.clearInterval(studentCourseState.explorerTimer);
    studentCourseState.explorerTimer = null;
    studentCourseState.explorerPlaying = false;
  }

  function startProtocolExplorer() {
    stopProtocolExplorer();
    studentCourseState.explorerPlaying = true;
    var lesson = explorerLessonById(studentCourseState.explorerProtocol);
    studentCourseState.explorerTimer = window.setInterval(function () {
      if (studentCourseState.explorerEvent >= lesson.events.length - 1) {
        stopProtocolExplorer();
        renderDashboard();
        return;
      }
      studentCourseState.explorerEvent++;
      renderDashboard();
    }, Math.round(1800 / studentCourseState.explorerSpeed));
  }

  function explorerPacket(time, source, destination, protocol, info, size, from, to, route) {
    return {
      time: time,
      source: source,
      destination: destination,
      protocol: protocol,
      info: info,
      size: size,
      from: from,
      to: to,
      route: route
    };
  }

  function explorerEvent(step, title, explanation, packet) {
    return { step: step, title: title, explanation: explanation, packet: packet || null };
  }

  function protocolExplorerLessons() {
    var clientRouter = ['client-router'];
    var routerDns = ['router-dns'];
    var dnsClient = ['router-dns', 'client-router'];
    var routerServer = ['client-router', 'router-internet', 'internet-server'];
    var serverClient = ['internet-server', 'router-internet', 'client-router'];
    var catalog = [
      ['http', 'HTTP', 'Hypertext Transfer Protocol', 'application', 7, 'Hypertext Transfer Protocol'],
      ['https', 'HTTPS', 'HTTP Secure', 'security', 7, 'HTTP Secure'],
      ['websocket', 'WebSocket', 'Two-way web messaging', 'application', 7, 'Two-way web messaging'],
      ['webrtc', 'WebRTC', 'Browser video calls', 'application', 7, 'Browser video calls'],
      ['sip', 'SIP', 'Internet phone calls', 'application', 7, 'Internet phone calls'],
      ['rtsp', 'RTSP', 'IP camera streams', 'application', 7, 'IP camera streams'],
      ['rtmp', 'RTMP', 'Live streaming upload', 'application', 7, 'Live streaming upload'],
      ['quic', 'QUIC', 'HTTP/3 over UDP', 'application', 4, 'HTTP/3 over UDP'],
      ['tcp', 'TCP', 'Transmission Control Protocol', 'core', 4, 'Transmission Control Protocol'],
      ['udp', 'UDP', 'User Datagram Protocol', 'core', 4, 'User Datagram Protocol'],
      ['ip', 'IP', 'Internet Protocol', 'core', 3, 'Internet Protocol'],
      ['bgp', 'BGP', 'Routing between networks', 'core', 3, 'Border Gateway Protocol'],
      ['ipv6', 'IPv6', 'Address setup, neighbour discovery', 'core', 3, 'Internet Protocol version 6'],
      ['dns', 'DNS', 'Domain Name System', 'core', 7, 'Domain Name System'],
      ['doh', 'DNS over HTTPS', 'Private DNS lookups', 'application', 7, 'DNS over HTTPS'],
      ['dnssec', 'DNSSEC', 'Signed DNS answers', 'security', 7, 'Domain Name System Security Extensions'],
      ['dhcp', 'DHCP', 'Dynamic Host Configuration', 'core', 7, 'Dynamic Host Configuration Protocol'],
      ['icmp', 'ICMP', 'Internet Control Message', 'core', 3, 'Internet Control Message Protocol'],
      ['igmp', 'IGMP', 'Multicast and TV channels', 'core', 3, 'Internet Group Management Protocol'],
      ['ntp', 'NTP', 'Network Time Protocol', 'core', 7, 'Network Time Protocol'],
      ['ethernet', 'Ethernet', 'Frames and switches', 'core', 2, 'Ethernet'],
      ['pppoe', 'PPPoE', 'Broadband logins', 'application', 2, 'Point-to-Point Protocol over Ethernet'],
      ['wifi', 'Wi-Fi', 'Joining a network (WPA2)', 'security', 2, 'Wireless networking'],
      ['wpa3', 'WPA3', 'Wi-Fi Protected Access 3', 'security', 2, 'Wi-Fi Protected Access 3'],
      ['radius', 'RADIUS', '802.1X Enterprise Wi-Fi', 'security', 7, 'Remote Authentication Dial-In User Service'],
      ['captive-portal', 'Captive Portal', 'Hotel and café Wi-Fi logins', 'security', 7, 'Captive portal'],
      ['smtp', 'SMTP', 'Simple Mail Transfer Protocol', 'application', 7, 'Simple Mail Transfer Protocol'],
      ['pop3', 'POP3', 'Post Office Protocol v3', 'application', 7, 'Post Office Protocol version 3'],
      ['imap', 'IMAP', 'Internet Message Access', 'application', 7, 'Internet Message Access Protocol'],
      ['ftp', 'FTP', 'File Transfer Protocol', 'application', 7, 'File Transfer Protocol'],
      ['smb', 'SMB', 'Windows file sharing', 'application', 7, 'Server Message Block'],
      ['ssh', 'SSH', 'Secure Shell', 'application', 7, 'Secure Shell'],
      ['tls-ssl', 'TLS/SSL', 'Transport Layer Security', 'security', 6, 'Transport Layer Security'],
      ['http-proxy', 'HTTP Proxy', 'Forward proxy and CONNECT', 'application', 7, 'HTTP proxy'],
      ['socks5', 'SOCKS5', 'Socket Secure proxy', 'application', 5, 'Socket Secure version 5'],
      ['reverse-proxy', 'Reverse Proxy', 'TLS offloading', 'application', 7, 'Reverse proxy'],
      ['wireguard', 'WireGuard', 'A modern VPN', 'security', 3, 'WireGuard VPN'],
      ['ipsec', 'IPsec', 'IKEv2 and ESP', 'security', 3, 'Internet Protocol Security'],
      ['modbus', 'Modbus', 'Industrial control (OT)', 'application', 7, 'Modbus']
    ];
    var lessons = [
      {
        id: 'http', name: 'HTTP', fullName: 'Hypertext Transfer Protocol', category: 'application', layer: 7,
        summary: 'Follow a browser request from DNS lookup through TCP connection to a page response.',
        steps: [['Client request', 'Browser prepares the request'], ['DNS resolution', 'Find the server IP address'], ['TCP connection', 'Open a reliable connection'], ['HTTP exchange', 'Request and response messages'], ['Page rendering', 'Browser displays the content']],
        events: [
          explorerEvent(0, 'Browser prepares a request', 'The browser has a hostname but needs an IP address before it can connect. No network packet has left the device yet.'),
          explorerEvent(1, 'DNS query leaves the client', 'The client asks its configured resolver for the IPv4 address of www.example.com. DNS commonly uses UDP port 53 for this query.', explorerPacket('0.000s', '192.168.1.10', '8.8.8.8', 'DNS / UDP', 'Standard query A www.example.com', '75 B', 'client', 'router', ['client-router', 'router-dns'])),
          explorerEvent(1, 'DNS answer returns', 'The resolver responds with 203.0.113.10. The browser can now address the server; DNS did not carry the web page itself.', explorerPacket('0.012s', '8.8.8.8', '192.168.1.10', 'DNS / UDP', 'Standard query response A 203.0.113.10', '91 B', 'dns', 'router', dnsClient)),
          explorerEvent(2, 'TCP SYN: client asks to connect', 'The client starts TCP’s three-way handshake with a SYN. The ephemeral source port identifies this client-side connection.', explorerPacket('0.024s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 80 [SYN] Seq=0', '66 B', 'client', 'router', clientRouter)),
          explorerEvent(2, 'TCP SYN-ACK: server agrees', 'The server acknowledges the client’s SYN and sends its own SYN. The handshake synchronizes both sides before application data.', explorerPacket('0.036s', '203.0.113.10', '192.168.1.10', 'TCP', '80 → 52344 [SYN, ACK] Ack=1', '66 B', 'server', 'router', serverClient)),
          explorerEvent(2, 'TCP ACK: connection is ready', 'The client acknowledges the server’s SYN. The TCP connection is established; HTTP can now send its request.', explorerPacket('0.041s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 80 [ACK] Ack=1', '54 B', 'client', 'router', clientRouter)),
          explorerEvent(3, 'HTTP GET reaches the server', 'The browser sends an HTTP request with a method, path, headers, and host name. HTTP uses TCP here, but the request is not encrypted.', explorerPacket('0.052s', '192.168.1.10', '203.0.113.10', 'HTTP / TCP', 'GET / HTTP/1.1 · Host: www.example.com', '517 B', 'client', 'router', routerServer)),
          explorerEvent(3, 'HTTP response returns', 'The server responds with a status such as 200 OK and page content. Real content may be split across multiple TCP segments.', explorerPacket('0.084s', '203.0.113.10', '192.168.1.10', 'HTTP / TCP', 'HTTP/1.1 200 OK · Content-Type: text/html', '1,284 B', 'server', 'router', serverClient)),
          explorerEvent(4, 'Browser renders the page', 'The browser processes the response and displays the page. A real page may trigger additional DNS lookups and requests for scripts, images, and stylesheets.')
        ]
      },
      {
        id: 'https', name: 'HTTPS', fullName: 'HTTP over TLS', category: 'security', layer: 7,
        summary: 'See how TCP and a TLS handshake establish an encrypted web session.',
        steps: [['Resolve host', 'Find the server address'], ['Connect', 'Complete the TCP handshake'], ['Client hello', 'Offer TLS versions and options'], ['Server hello', 'Agree keys and authenticate'], ['Encrypted request', 'Send HTTP inside TLS']],
        events: [
          explorerEvent(0, 'Browser requests a secure site', 'The browser prepares an HTTPS connection. DNS still resolves the host name before the encrypted session can begin.'),
          explorerEvent(0, 'DNS resolves the host', 'The resolver returns the server IP address so the client knows where to connect.', explorerPacket('0.000s', '192.168.1.10', '8.8.8.8', 'DNS / UDP', 'Query A secure.example.com', '79 B', 'client', 'router', ['client-router', 'router-dns'])),
          explorerEvent(1, 'TCP connection is established', 'A three-way handshake creates the reliable transport connection, typically to TCP port 443.', explorerPacket('0.018s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 443 [SYN, ACK exchange]', '66 B', 'client', 'router', clientRouter)),
          explorerEvent(2, 'TLS ClientHello is sent', 'The client offers TLS versions and cipher suites and includes the host name with SNI. This handshake message is visible before encryption is established.', explorerPacket('0.032s', '192.168.1.10', '203.0.113.10', 'TLS', 'ClientHello · SNI secure.example.com', '517 B', 'client', 'router', routerServer)),
          explorerEvent(3, 'Server proves its identity', 'The server sends its certificate and negotiates cryptographic parameters. The client validates the certificate chain and hostname.', explorerPacket('0.064s', '203.0.113.10', '192.168.1.10', 'TLS', 'ServerHello · Certificate · key agreement', '1,420 B', 'server', 'router', serverClient)),
          explorerEvent(3, 'Session keys are established', 'Both endpoints derive session keys. Modern TLS uses authenticated encryption to protect confidentiality and integrity.', explorerPacket('0.078s', '192.168.1.10', '203.0.113.10', 'TLS', 'Finished · encrypted handshake data', '112 B', 'client', 'router', clientRouter)),
          explorerEvent(4, 'Encrypted HTTP request travels', 'HTTP now runs inside the encrypted TLS session. Network observers can see endpoint metadata, but not the protected page contents.', explorerPacket('0.091s', '192.168.1.10', '203.0.113.10', 'TLS / TCP', 'Application data · encrypted HTTP request', '638 B', 'client', 'router', routerServer)),
          explorerEvent(4, 'Encrypted response returns', 'The server sends encrypted application data. The browser decrypts it and renders the HTTP response.', explorerPacket('0.132s', '203.0.113.10', '192.168.1.10', 'TLS / TCP', 'Application data · encrypted response', '2,048 B', 'server', 'router', serverClient))
        ]
      },
      {
        id: 'dns', name: 'DNS', fullName: 'Domain Name System', category: 'core', layer: 7,
        summary: 'Trace a recursive lookup from a client to a resolver and back.',
        steps: [['Client query', 'Ask the recursive resolver'], ['Root referral', 'Find the right top-level domain'], ['TLD referral', 'Find the authoritative server'], ['Authoritative answer', 'Return the requested record']],
        events: [
          explorerEvent(0, 'Client asks its resolver', 'The client sends a DNS question for www.example.com to its configured recursive resolver.', explorerPacket('0.000s', '192.168.1.10', '8.8.8.8', 'DNS / UDP', 'Query A www.example.com', '75 B', 'client', 'router', ['client-router', 'router-dns'])),
          explorerEvent(1, 'Resolver asks a root server', 'If the answer is not cached, the recursive resolver begins iteration by asking a root server where to find the .com servers.', explorerPacket('0.014s', '8.8.8.8', '198.41.0.4', 'DNS / UDP', 'Root referral for .com name servers', '94 B', 'dns', 'internet', ['dns-internet'])),
          explorerEvent(2, 'Resolver asks the .com server', 'The TLD server refers the resolver to the authoritative name server for example.com.', explorerPacket('0.028s', '8.8.8.8', '192.5.6.30', 'DNS / UDP', 'TLD referral for example.com', '118 B', 'dns', 'internet', ['dns-internet'])),
          explorerEvent(3, 'Authoritative server returns the record', 'The authoritative server supplies the requested A record and its TTL. The recursive resolver can cache it for that period.', explorerPacket('0.046s', '203.0.113.53', '8.8.8.8', 'DNS / UDP', 'Answer A www.example.com → 203.0.113.10', '96 B', 'server', 'dns', ['dns-server'])),
          explorerEvent(3, 'Resolver answers the client', 'The resolver returns the result to the client. The browser can now start a connection to the returned address.', explorerPacket('0.058s', '8.8.8.8', '192.168.1.10', 'DNS / UDP', 'Answer A www.example.com → 203.0.113.10', '91 B', 'dns', 'router', dnsClient))
        ]
      },
      {
        id: 'tcp', name: 'TCP', fullName: 'Transmission Control Protocol', category: 'core', layer: 4,
        summary: 'Watch a reliable connection open, exchange data, and acknowledge delivery.',
        steps: [['SYN', 'Client requests a connection'], ['SYN-ACK', 'Server acknowledges and responds'], ['ACK', 'Client completes the handshake'], ['Data transfer', 'Sequence numbers track bytes'], ['Acknowledgment', 'Receiver confirms progress']],
        events: [
          explorerEvent(0, 'Client sends SYN', 'The client chooses an initial sequence number and requests a connection to the listening server port.', explorerPacket('0.000s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 443 [SYN] Seq=0', '66 B', 'client', 'router', clientRouter)),
          explorerEvent(1, 'Server replies SYN-ACK', 'The server acknowledges the client sequence and advertises its own initial sequence number.', explorerPacket('0.012s', '203.0.113.10', '192.168.1.10', 'TCP', '443 → 52344 [SYN, ACK] Ack=1', '66 B', 'server', 'router', serverClient)),
          explorerEvent(2, 'Client completes handshake', 'The final ACK confirms both sides are synchronized. The connection is established.', explorerPacket('0.024s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 443 [ACK] Seq=1 Ack=1', '54 B', 'client', 'router', clientRouter)),
          explorerEvent(3, 'Data is segmented and delivered', 'TCP divides application data into segments and numbers bytes so the receiver can order and reassemble them.', explorerPacket('0.031s', '192.168.1.10', '203.0.113.10', 'TCP', '52344 → 443 [PSH, ACK] Len=512 Seq=1', '566 B', 'client', 'router', routerServer)),
          explorerEvent(4, 'Receiver acknowledges bytes', 'The acknowledgment number tells the sender which byte the receiver expects next. Lost data can be retransmitted.', explorerPacket('0.044s', '203.0.113.10', '192.168.1.10', 'TCP', '443 → 52344 [ACK] Ack=513', '54 B', 'server', 'router', serverClient))
        ]
      },
      {
        id: 'udp', name: 'UDP', fullName: 'User Datagram Protocol', category: 'core', layer: 4,
        summary: 'Compare connectionless datagrams with TCP reliability.',
        steps: [['Build datagram', 'Application provides data and ports'], ['Send datagram', 'IP forwards it without a handshake'], ['Receive datagram', 'Application handles delivery']],
        events: [
          explorerEvent(0, 'Application creates a datagram', 'The application supplies source and destination ports. UDP adds a small header without opening a connection first.'),
          explorerEvent(1, 'Datagram is sent', 'The sender transmits the datagram. UDP does not guarantee delivery, ordering, or retransmission; the application may add its own recovery.', explorerPacket('0.000s', '192.168.1.10', '203.0.113.10', 'UDP', '53000 → 5004 · Datagram length 1,200', '1,208 B', 'client', 'router', routerServer)),
          explorerEvent(2, 'Receiver delivers data to the port', 'If the datagram reaches the host and the destination port is listening, UDP passes its payload to the application. No UDP acknowledgment is sent.', explorerPacket('0.018s', '203.0.113.10', '192.168.1.10', 'UDP', '5004 → 53000 · Response datagram', '384 B', 'server', 'router', serverClient))
        ]
      },
      {
        id: 'dhcp', name: 'DHCP', fullName: 'Dynamic Host Configuration Protocol', category: 'core', layer: 7,
        summary: 'Follow DORA: Discover, Offer, Request, and Acknowledge.',
        steps: [['Discover', 'Client broadcasts for configuration'], ['Offer', 'Server offers a lease'], ['Request', 'Client requests the offer'], ['Acknowledge', 'Server confirms the lease']],
        events: [
          explorerEvent(0, 'Discover: client seeks a DHCP server', 'A client without an address broadcasts a DHCPDISCOVER so a server on the local network can hear it.', explorerPacket('0.000s', '0.0.0.0', '255.255.255.255', 'DHCP / UDP', 'DHCPDISCOVER · Client has no address', '300 B', 'client', 'router', clientRouter)),
          explorerEvent(1, 'Offer: server proposes a lease', 'The server offers an available address and options such as subnet mask, default gateway, DNS server, and lease time.', explorerPacket('0.008s', '192.168.1.1', '255.255.255.255', 'DHCP / UDP', 'DHCPOFFER · yiaddr 192.168.1.10', '328 B', 'router', 'client', clientRouter)),
          explorerEvent(2, 'Request: client selects the offer', 'The client broadcasts a DHCPREQUEST identifying the selected server and requested address.', explorerPacket('0.015s', '0.0.0.0', '255.255.255.255', 'DHCP / UDP', 'DHCPREQUEST · Requested IP 192.168.1.10', '312 B', 'client', 'router', clientRouter)),
          explorerEvent(3, 'Acknowledge: lease is active', 'The server sends DHCPACK. The client configures the address and can begin normal network communication.', explorerPacket('0.022s', '192.168.1.1', '255.255.255.255', 'DHCP / UDP', 'DHCPACK · Lease time 86,400 seconds', '328 B', 'router', 'client', clientRouter))
        ]
      },
      {
        id: 'icmp', name: 'ICMP', fullName: 'Internet Control Message Protocol', category: 'core', layer: 3,
        summary: 'Trace an ICMP Echo request and reply used by ping.',
        steps: [['Create echo request', 'Ping sends an ICMP message'], ['Route request', 'Routers forward toward destination'], ['Return echo reply', 'Host responds if reachable']],
        events: [
          explorerEvent(0, 'Ping creates an Echo request', 'The source creates an ICMP Echo Request. ICMP is carried directly in IP rather than using TCP or UDP ports.', explorerPacket('0.000s', '192.168.1.10', '203.0.113.10', 'ICMP', 'Echo request · Type 8 · Code 0 · Seq=1', '84 B', 'client', 'router', clientRouter)),
          explorerEvent(1, 'Routers forward the IP packet', 'Each router examines the destination IP and forwards the packet according to its routing table. Firewalls may block ICMP.', explorerPacket('0.007s', '192.168.1.10', '203.0.113.10', 'ICMP / IP', 'TTL decreases at each routed hop', '84 B', 'router', 'internet', ['router-internet'])),
          explorerEvent(2, 'Destination returns an Echo reply', 'A reachable host may answer with an Echo Reply. A reply is evidence of this test, not proof that every application service works.', explorerPacket('0.021s', '203.0.113.10', '192.168.1.10', 'ICMP', 'Echo reply · Type 0 · Code 0 · Seq=1', '84 B', 'server', 'router', serverClient))
        ]
      },
      {
        id: 'ipsec', name: 'IPsec', fullName: 'Internet Protocol Security', category: 'security', layer: 3,
        summary: 'IKEv2 negotiates keys and authenticates the peers; ESP then protects traffic through the VPN tunnel.',
        steps: [
          ['IKE_SA_INIT', 'Agree on algorithms and exchange keys'],
          ['A NAT in the way', 'Detect NAT and move IKE to UDP 4500'],
          ['IKE_AUTH', 'Authenticate peers inside encryption'],
          ['Into the tunnel', 'Protect the original packet with ESP'],
          ['Out and back', 'Route through the gateway and return home'],
          ['Which VPN?', 'Compare IPsec and WireGuard']
        ],
        events: [
          explorerEvent(0, 'Initiator sends IKE_SA_INIT', 'The client and VPN gateway negotiate IKE algorithms and exchange Diffie–Hellman key material. NAT-detection payloads help each peer determine whether an address or port was translated.', explorerPacket('0.000s', '192.168.1.10:500', '192.0.2.51:500', 'IKE / UDP 500', 'IKE_SA_INIT MID=00 · Initiator request', '242 B', 'client', 'internet', ['client-router', 'router-internet'])),
          explorerEvent(0, 'Responder returns IKE_SA_INIT', 'The gateway selects the proposal and returns its key-exchange data. The NAT-detection hashes indicate that a NAT exists between the peers.', explorerPacket('0.017s', '192.0.2.51:500', '192.168.1.10:500', 'IKE / UDP 500', 'IKE_SA_INIT MID=00 · Responder response · NAT detected', '242 B', 'internet', 'client', ['router-internet', 'client-router'])),
          explorerEvent(1, 'NAT is detected; switch to UDP 4500', 'The NAT changes the client address or port, so the peers use NAT Traversal (NAT-T). IKE continues on UDP 4500, and ESP data is encapsulated in UDP to cross the translator.', null),
          explorerEvent(2, 'Initiator sends encrypted IKE_AUTH', 'The peers authenticate with their configured credentials and negotiate the IPsec child security association. IKE_AUTH messages are encrypted and now travel over UDP 4500.', explorerPacket('0.034s', '198.51.100.200:4500', '192.0.2.51:4500', 'IKE / UDP 4500', 'IKE_AUTH MID=01 · Initiator request', '1,230 B', 'client', 'internet', ['client-router', 'router-internet'])),
          explorerEvent(2, 'Responder completes IKE_AUTH', 'The gateway verifies the peer and completes child-SA negotiation. Both sides now hold matching keys and traffic selectors for protected traffic.', explorerPacket('0.052s', '192.0.2.51:4500', '198.51.100.200:4500', 'IKE / UDP 4500', 'IKE_AUTH MID=01 · Responder response', '1,182 B', 'internet', 'client', ['router-internet', 'client-router'])),
          explorerEvent(3, 'Protected traffic enters the tunnel', 'The client wraps an inner packet in ESP and sends it to the VPN gateway. With NAT-T, the ESP packet is carried inside UDP 4500; observers on the path cannot read the protected inner packet.', explorerPacket('0.070s', '198.51.100.200:4500', '192.0.2.51:4500', 'ESP-in-UDP', 'Encrypted inner packet · SPI=0xc5a1e7d2', '130 B', 'client', 'internet', ['client-router', 'router-internet', 'internet-server'])),
          explorerEvent(4, 'Gateway forwards the inner TCP request', 'The gateway verifies and decrypts ESP, then forwards the original TCP SYN toward the application server. This inner packet is visible at the tunnel endpoint, not to the intervening NAT.', explorerPacket('0.085s', '192.168.1.10', '10.0.0.20', 'TCP', '52344 → 443 [SYN] · Inner tunnel traffic', '66 B', 'client', 'server', ['client-router', 'router-internet', 'internet-server'])),
          explorerEvent(4, 'Application server replies', 'The server returns a SYN-ACK to the client address routed through the VPN. The gateway encrypts that response before sending it back across the tunnel.', explorerPacket('0.095s', '10.0.0.20', '192.168.1.10', 'TCP', '443 → 52344 [SYN, ACK] · Inner tunnel traffic', '66 B', 'server', 'client', ['internet-server', 'router-internet', 'client-router'])),
          explorerEvent(4, 'Encrypted response returns through ESP', 'The VPN gateway wraps the reply in ESP and sends it back over UDP 4500. The client verifies and decrypts the packet, then delivers the TCP response to the application.', explorerPacket('0.105s', '192.0.2.51:4500', '198.51.100.200:4500', 'ESP-in-UDP', 'Encrypted return packet · SPI=0x8b3f6a11', '130 B', 'internet', 'client', ['router-internet', 'client-router'])),
          explorerEvent(5, 'Compare IPsec and WireGuard', 'Both VPNs protect IP traffic between peers. IPsec uses IKEv2 and ESP and is widely supported by operating systems and network appliances; WireGuard uses a smaller, opinionated protocol design. Choose based on peer support, identity and policy needs, and operational requirements.', null)
        ]
      }
    ];
    var lessonIds = Object.create(null);
    lessons.forEach(function (lesson) { lessonIds[lesson.id] = true; });
    var additions = catalog.filter(function (protocol) {
      return !lessonIds[protocol[0]];
    }).map(function (protocol) {
      var description = protocol[2];
      var layer = protocol[4];
      return {
        id: protocol[0],
        name: protocol[1],
        fullName: protocol[5],
        tagline: description,
        category: protocol[3],
        layer: layer,
        summary: description,
        steps: [
          ['Protocol overview', 'Understand its primary role'],
          ['OSI layer', 'Place it in the network model'],
          ['In context', 'See where it is commonly used']
        ],
        events: [
          explorerEvent(0, protocol[1] + ' overview', description + '. This explorer provides a conceptual overview; it does not simulate packet exchange for this protocol.'),
          explorerEvent(1, 'OSI layer ' + layer, protocol[1] + ' is shown at OSI layer ' + layer + '. Real protocol stacks do not always map cleanly to a single OSI layer.'),
          explorerEvent(2, protocol[1] + ' in context', description + '. Use the overview to identify its role; no live network traffic is generated.')
        ]
      };
    });
    lessons.concat(additions).forEach(function (lesson) {
      var protocol = catalog.find(function (item) { return item[0] === lesson.id; });
      lesson.tagline = protocol[2];
    });
    return lessons.concat(additions);
  }

  function explorerLessonById(id) {
    var lessons = protocolExplorerLessons();
    return lessons.find(function (lesson) { return lesson.id === id; }) || lessons[0];
  }

  function explorerCurrentEvent(lesson) {
    var index = Math.max(0, Math.min(studentCourseState.explorerEvent, lesson.events.length - 1));
    return { event: lesson.events[index], index: index };
  }

  function explorerFilteredLessons() {
    var query = studentCourseState.explorerSearch.trim().toLowerCase();
    return protocolExplorerLessons().filter(function (lesson) {
      return (studentCourseState.explorerCategory === 'all' || lesson.category === studentCourseState.explorerCategory)
        && (studentCourseState.explorerLayer === 'all' || lesson.layer === Number(studentCourseState.explorerLayer))
        && (!query || (lesson.name + ' ' + lesson.fullName + ' ' + lesson.tagline + ' ' + lesson.summary).toLowerCase().indexOf(query) !== -1);
    });
  }

  function renderExplorerProtocolList() {
    var lessons = explorerFilteredLessons();
    if (!lessons.length) return '<p class="client-desk-explorer-empty">No protocols match this filter.</p>';
    return lessons.map(function (lesson) {
      var selected = lesson.id === studentCourseState.explorerProtocol;
      return '<button type="button" class="client-desk-explorer-protocol' + (selected ? ' is-selected' : '') + '" data-action="explorer-protocol" data-explorer-protocol="' + lesson.id + '" aria-pressed="' + selected + '"><span class="client-desk-explorer-protocol-dot is-' + lesson.category + '"></span><span><strong>' + escapeHtml(lesson.name) + '</strong><small>' + escapeHtml(lesson.tagline || lesson.fullName) + '</small></span><span class="client-desk-explorer-chevron" aria-hidden="true">›</span></button>';
    }).join('');
  }

  function explorerPacketAt(lesson, eventIndex) {
    for (var index = eventIndex; index >= 0; index--) {
      if (lesson.events[index].packet) return { packet: lesson.events[index].packet, index: index };
    }
    return null;
  }

  function explorerNodePosition(node) {
    var positions = {
      client: [11, 72],
      router: [39, 48],
      dns: [68, 25],
      server: [86, 31],
      internet: [72, 72]
    };
    return positions[node] || positions.client;
  }

  function explorerDeviceIcon(kind) {
    if (kind === 'PC') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="12" rx="1.5"></rect><path d="M8.5 20h7M12 16.5V20"></path></svg>';
    }
    if (kind === 'GW' || kind === 'NAT') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11V5m12 6V5"></path><rect x="3.5" y="11" width="17" height="8" rx="2"></rect><circle cx="8" cy="15" r=".7"></circle><circle cx="12" cy="15" r=".7"></circle><path d="M16 15h1"></path></svg>';
    }
    if (kind === 'VPN') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 7 3v5c0 4.5-2.8 8-7 10-4.2-2-7-5.5-7-10V6l7-3Z"></path><path d="M9 12h6m-3-3v6"></path></svg>';
    }
    if (kind === 'NET') {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 18.5h11a4 4 0 0 0 .4-8 6 6 0 0 0-11.3-1.2 4.6 4.6 0 0 0-.1 9.2Z"></path></svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="1.5"></rect><path d="M8 8h8m-8 4h8m-8 4h4"></path><circle cx="16.5" cy="16" r=".6"></circle></svg>';
  }

  function explorerRoutePath(links, route, from) {
    if (!route.length) return '';
    var currentNode = from;
    var start = explorerNodePosition(currentNode);
    var path = 'M ' + start[0] * 10 + ' ' + start[1] * 5;
    var nodes = [currentNode];
    for (var index = 0; index < route.length; index++) {
      var link = links.find(function (item) { return item.id === route[index]; });
      if (!link) return '';
      var nextNode = currentNode === link.from ? link.to : currentNode === link.to ? link.from : '';
      if (!nextNode) return '';
      var position = explorerNodePosition(nextNode);
      path += ' L ' + position[0] * 10 + ' ' + position[1] * 5;
      nodes.push(nextNode);
      currentNode = nextNode;
      start = position;
    }
    return { path: path, destination: currentNode, nodes: nodes };
  }

  function renderExplorerNetworkMap(lesson, currentEvent) {
    var packetInfo = explorerPacketAt(lesson, currentEvent.index);
    var packet = packetInfo && packetInfo.packet;
    var route = packet ? packet.route : [];
    var links = [
      { id: 'client-router', from: 'client', to: 'router' },
      { id: 'router-dns', from: 'router', to: 'dns' },
      { id: 'dns-server', from: 'dns', to: 'server' },
      { id: 'router-internet', from: 'router', to: 'internet' },
      { id: 'internet-server', from: 'internet', to: 'server' },
      { id: 'dns-internet', from: 'dns', to: 'internet' }
    ];
    var routeInfo = packet ? explorerRoutePath(links, route, packet.from) : null;
    var activeNodes = routeInfo ? [packet.from, routeInfo.destination] : [];
    var visitedNodes = routeInfo ? routeInfo.nodes.slice(1) : [];
    var isDns = lesson.id === 'dns';
    var nodes = lesson.id === 'ipsec'
      ? [
        ['client', 'Client', '192.168.1.10', 'PC'],
        ['router', 'Home router', '198.51.100.200', 'NAT'],
        ['dns', 'Transit network', 'Internet', 'NET'],
        ['server', 'App server', '10.0.0.20', 'APP'],
        ['internet', 'VPN gateway', '192.0.2.51', 'VPN']
      ]
      : isDns
        ? [
          ['client', 'Client', '192.168.1.10', 'PC'],
          ['router', 'Router', '192.168.1.1', 'GW'],
          ['dns', 'Recursive resolver', '8.8.8.8', 'DNS'],
          ['server', 'Authoritative DNS', '203.0.113.53', 'AUTH'],
          ['internet', 'Root / TLD DNS', 'External DNS', 'ROOT']
        ]
        : [
          ['client', 'Client', '192.168.1.10', 'PC'],
          ['router', 'Router', '192.168.1.1', 'GW'],
          ['dns', 'DNS Resolver', '8.8.8.8', 'DNS'],
          ['server', 'Web Server', '203.0.113.10', 'SRV'],
          ['internet', 'Internet', 'External network', 'NET']
        ];
    var linkMarkup = links.map(function (link) {
      var from = explorerNodePosition(link.from);
      var to = explorerNodePosition(link.to);
      var path = 'M ' + from[0] * 10 + ' ' + from[1] * 5 + ' L ' + to[0] * 10 + ' ' + to[1] * 5;
      return '<path class="client-desk-explorer-link" data-route-link="' + link.id + '" d="' + path + '"></path>';
    }).join('');
    var nodeMarkup = nodes.map(function (node) {
      var position = explorerNodePosition(node[0]);
      return '<div class="client-desk-explorer-device is-' + node[0] + (activeNodes.indexOf(node[0]) !== -1 ? ' is-active' : '') + (visitedNodes.indexOf(node[0]) !== -1 ? ' is-visited' : '') + '" style="left:' + position[0] + '%;top:' + position[1] + '%"><span class="client-desk-explorer-device-icon" aria-hidden="true">' + explorerDeviceIcon(node[3]) + '</span><span class="client-desk-explorer-device-kind">' + escapeHtml(node[3]) + '</span><strong>' + escapeHtml(node[1]) + '</strong><small>' + escapeHtml(node[2]) + '</small></div>';
    }).join('');
    var routePath = routeInfo ? routeInfo.path : '';
    var routeMarkup = routeInfo
      ? '<path class="client-desk-explorer-route-direction" d="' + routeInfo.path + '" marker-end="url(#explorer-route-arrow)"></path>'
      : '';
    var routeLabel = routeInfo
      ? routeInfo.nodes.map(function (nodeId) {
        var node = nodes.find(function (item) { return item[0] === nodeId; });
        return node ? node[1] : nodeId;
      }).join(' → ')
      : 'Waiting for next packet';
    var packetMarkup = '';
    if (packet && routePath) {
      var destination = explorerNodePosition(routeInfo.destination);
      var packetMessage = packet.info.replace(/^(?:Standard )?query (A|AAAA) /i, '$1? ');
      if (packetMessage.length > 40) packetMessage = packetMessage.slice(0, 39).trimEnd() + '…';
      var lineBreak = packetMessage.length > 21 ? packetMessage.lastIndexOf(' ', 21) : -1;
      if (lineBreak < 1 && packetMessage.length > 21) lineBreak = 21;
      var packetLines = lineBreak > 0
        ? [packetMessage.slice(0, lineBreak), packetMessage.slice(lineBreak + 1)]
        : [packetMessage];
      var bubbleWidth = 240;
      var bubbleHeight = packetLines.length > 1 ? 56 : 40;
      var packetStart = explorerNodePosition(packet.from);
      var routeXs = routeInfo.nodes.map(function (nodeId) { return explorerNodePosition(nodeId)[0] * 10; });
      var routeMinX = Math.min.apply(Math, routeXs);
      var routeMaxX = Math.max.apply(Math, routeXs);
      var bubbleOffset = Math.max(5 - routeMinX, Math.min(995 - routeMaxX - bubbleWidth, -bubbleWidth / 2));
      var bubbleLeft = packetStart[0] * 10 + bubbleOffset;
      var bubbleTail = packetStart[0] * 10 - bubbleLeft;
      var bubbleText = packetLines.map(function (line, index) {
        return '<tspan x="' + bubbleWidth / 2 + '" dy="' + (index ? 20 : 0) + '">' + escapeHtml(line) + '</tspan>';
      }).join('');
      var bubbleMarkup = '<g class="client-desk-explorer-packet-bubble" transform="translate(-' + bubbleTail + ' ' + (-bubbleHeight - 20) + ')"><path class="client-desk-explorer-packet-bubble-tail" d="M ' + (bubbleTail - 8) + ' ' + bubbleHeight + ' L ' + bubbleTail + ' ' + (bubbleHeight + 12) + ' L ' + (bubbleTail + 8) + ' ' + bubbleHeight + ' Z"></path><rect class="client-desk-explorer-packet-bubble-bg" x="0" y="0" width="' + bubbleWidth + '" height="' + bubbleHeight + '" rx="8"></rect><text class="client-desk-explorer-packet-bubble-text" x="' + bubbleWidth / 2 + '" y="' + (packetLines.length > 1 ? 20 : 25) + '">' + bubbleText + '</text></g>';
      var packetShape = bubbleMarkup + '<circle class="client-desk-explorer-packet-dot" cx="0" cy="0" r="10"></circle>';
      packetMarkup = '<g class="client-desk-explorer-packet-motion" aria-hidden="true"><animateMotion dur="1.2s" path="' + routePath + '" fill="freeze"></animateMotion>' + packetShape + '</g><g class="client-desk-explorer-packet-static" transform="translate(' + destination[0] * 10 + ' ' + destination[1] * 5 + ')" aria-hidden="true">' + packetShape + '</g>';
    }
    return '<div class="client-desk-explorer-map" role="img" aria-label="Conceptual network map for ' + escapeHtml(lesson.name) + '">' +
      '<svg viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="explorer-route-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 8 4 0 8z"></path></marker></defs>' + linkMarkup + routeMarkup + '</svg>' +
      nodeMarkup + '<svg class="client-desk-explorer-packet-layer" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">' + packetMarkup + '</svg>' +
      '<div class="client-desk-explorer-map-label">HOP ROUTE · ' + escapeHtml(routeLabel) + '</div>' +
      '<div class="client-desk-explorer-map-note">Illustrative traffic only — no packets are sent from your device.</div></div>';
  }

  function renderExplorerSequence(lesson, currentEvent) {
    var events = lesson.events.slice(0, currentEvent.index + 1);
    return '<div class="client-desk-explorer-sequence" aria-label="Protocol message sequence">' + events.map(function (item, index) {
      var packet = item.packet;
      var source = packet ? packet.source : 'Browser / host';
      var destination = packet ? packet.destination : 'Local application';
      return '<button type="button" class="client-desk-explorer-sequence-event' + (index === currentEvent.index ? ' is-current' : '') + '" data-action="explorer-event" data-explorer-event="' + index + '" aria-current="' + (index === currentEvent.index ? 'step' : 'false') + '"><span class="client-desk-explorer-sequence-number">' + (index + 1) + '</span><span class="client-desk-explorer-sequence-content"><strong>' + escapeHtml(item.title) + '</strong><small>' + escapeHtml(source) + ' → ' + escapeHtml(destination) + '</small></span><span class="client-desk-explorer-sequence-protocol">' + escapeHtml(packet ? packet.protocol : 'LOCAL') + '</span></button>';
    }).join('') + '</div>';
  }

  function renderExplorerStepDetails(lesson, currentEvent) {
    var event = currentEvent.event;
    var packet = event.packet;
    var currentStep = event.step;
    var details = packet
      ? '<div class="client-desk-explorer-packet-summary"><p class="client-desk-explorer-kicker">CURRENT PACKET · ' + escapeHtml(packet.protocol) + '</p><strong>' + escapeHtml(packet.info) + '</strong><dl><div><dt>Source</dt><dd>' + escapeHtml(packet.source) + '</dd></div><div><dt>Destination</dt><dd>' + escapeHtml(packet.destination) + '</dd></div><div><dt>Size</dt><dd>' + escapeHtml(packet.size) + '</dd></div></dl></div>'
      : '<div class="client-desk-explorer-packet-summary is-local"><p class="client-desk-explorer-kicker">LOCAL PROCESSING</p><strong>No network packet at this stage</strong><p>The device is preparing or processing application data before the next transmission.</p></div>';
    return '<aside class="client-desk-explorer-details" aria-live="polite"><div class="client-desk-explorer-details-head"><p class="client-desk-explorer-kicker">STEP ' + (currentStep + 1) + ' OF ' + lesson.steps.length + ' · EVENT ' + (currentEvent.index + 1) + ' OF ' + lesson.events.length + '</p><span class="client-desk-explorer-layer">OSI LAYER ' + lesson.layer + '</span></div><h3>' + escapeHtml(lesson.steps[currentStep][0]) + '</h3><p class="client-desk-explorer-details-subtitle">' + escapeHtml(event.title) + '</p><p>' + escapeHtml(event.explanation) + '</p>' + details +
      '<div class="client-desk-explorer-concept"><strong>Protocol focus</strong><p>' + escapeHtml(lesson.summary) + '</p></div>' +
      '<div class="client-desk-explorer-detail-nav"><button type="button" class="btn ghost" data-action="explorer-prev" ' + (currentEvent.index === 0 ? 'disabled' : '') + '>← Previous</button><button type="button" class="btn ghost" data-action="explorer-next" ' + (currentEvent.index === lesson.events.length - 1 ? 'disabled' : '') + '>Next →</button></div></aside>';
  }

  function renderExplorerPacketFlow(lesson, currentEvent) {
    var activePacket = explorerPacketAt(lesson, currentEvent.index);
    var totalPackets = lesson.events.filter(function (event) { return Boolean(event.packet); }).length;
    var packetNumber = 0;
    var packets = lesson.events.map(function (event, index) {
      if (index > currentEvent.index || !event.packet) return '';
      var packet = event.packet;
      packetNumber++;
      var isSelected = activePacket && activePacket.index === index;
      var packetLabel = 'Packet ' + packetNumber + ' of ' + totalPackets;
      return '<li><button type="button" class="client-desk-explorer-flow-event' + (isSelected ? ' is-selected' : '') + '" data-action="explorer-event" data-explorer-event="' + index + '" aria-label="Show ' + packetLabel + ': ' + escapeHtml(packet.protocol) + ', ' + escapeHtml(packet.source) + ' to ' + escapeHtml(packet.destination) + '" aria-current="' + (isSelected ? 'step' : 'false') + '">' +
        '<span class="client-desk-explorer-flow-index" aria-hidden="true">' + String(packetNumber).padStart(2, '0') + '</span><span class="client-desk-explorer-flow-body"><span class="client-desk-explorer-flow-event-head"><span>' + escapeHtml(packet.time) + '</span><span class="client-desk-explorer-packet-type is-' + packet.protocol.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '">' + escapeHtml(packet.protocol) + '</span></span>' +
        '<span class="client-desk-explorer-flow-endpoints"><span><small>SOURCE</small><strong>' + escapeHtml(packet.source) + '</strong></span><span class="client-desk-explorer-flow-arrow" aria-hidden="true">→</span><span><small>DESTINATION</small><strong>' + escapeHtml(packet.destination) + '</strong></span></span>' +
        '<span class="client-desk-explorer-flow-summary"><strong class="client-desk-explorer-flow-info">' + escapeHtml(packet.info) + '</strong><span class="client-desk-explorer-flow-size">' + escapeHtml(packet.size) + '</span></span></span></button></li>';
    }).join('');
    var packetCount = lesson.events.slice(0, currentEvent.index + 1).filter(function (event) { return Boolean(event.packet); }).length;
    return '<section class="client-desk-explorer-flow" id="explorer-packet-flow" aria-labelledby="explorer-flow-title"><div class="client-desk-explorer-flow-head"><div><h3 id="explorer-flow-title">Packet flow</h3><p>' + packetCount + ' of ' + totalPackets + ' packets reached · Select a numbered packet to revisit it</p></div></div>' +
      (packets ? '<ul class="client-desk-explorer-flow-list" aria-label="Packets in this lesson">' + packets + '</ul>' : '<p class="client-desk-explorer-no-packets">No packets yet. Advance the lesson to watch the exchange.</p>') + '</section>';
  }

  function renderProtocolExplorer() {
    var lessons = protocolExplorerLessons();
    var lesson = explorerLessonById(studentCourseState.explorerProtocol);
    var currentEvent = explorerCurrentEvent(lesson);
    var event = currentEvent.event;
    var categories = [['all', 'All'], ['core', 'Core'], ['application', 'Application'], ['security', 'Security']];
    var categoryMarkup = categories.map(function (category) {
      var count = category[0] === 'all' ? lessons.length : lessons.filter(function (item) { return item.category === category[0]; }).length;
      return '<button type="button" class="client-desk-explorer-filter' + (studentCourseState.explorerCategory === category[0] ? ' is-active' : '') + '" data-action="explorer-category" data-explorer-category="' + category[0] + '" aria-pressed="' + (studentCourseState.explorerCategory === category[0]) + '"><span>' + category[1] + '</span><small>' + count + '</small></button>';
    }).join('');
    var layerMarkup = ['all', 1, 2, 3, 4, 5, 6, 7].map(function (layer) {
      var label = layer === 'all' ? 'All' : String(layer);
      return '<button type="button" class="client-desk-explorer-layer-button' + (String(studentCourseState.explorerLayer) === String(layer) ? ' is-active' : '') + '" data-action="explorer-layer" data-explorer-layer="' + layer + '" aria-label="' + (layer === 'all' ? 'All OSI layers' : 'OSI layer ' + layer) + '" aria-pressed="' + (String(studentCourseState.explorerLayer) === String(layer)) + '">' + label + '</button>';
    }).join('');
    var stepList = lesson.steps.map(function (step, index) {
      var isCurrent = event.step === index;
      var isDone = event.step > index;
      return '<button type="button" class="client-desk-explorer-step' + (isCurrent ? ' is-current' : '') + (isDone ? ' is-complete' : '') + '" data-action="explorer-step" data-explorer-step="' + index + '" aria-current="' + (isCurrent ? 'step' : 'false') + '"><span class="client-desk-explorer-step-number">' + (isDone ? '✓' : index + 1) + '</span><span><strong>' + escapeHtml(step[0]) + '</strong><small>' + escapeHtml(step[1]) + '</small></span></button>';
    }).join('');
    var viewButtons = [['network', 'Network'], ['sequence', 'Sequence']].map(function (view) {
      return '<button type="button" class="client-desk-explorer-view-button' + (studentCourseState.explorerMode === view[0] ? ' is-active' : '') + '" data-action="explorer-mode" data-explorer-mode="' + view[0] + '" aria-pressed="' + (studentCourseState.explorerMode === view[0]) + '">' + view[1] + '</button>';
    }).join('');
    var stage = studentCourseState.explorerMode === 'network'
      ? renderExplorerNetworkMap(lesson, currentEvent)
      : renderExplorerSequence(lesson, currentEvent);
    var playLabel = studentCourseState.explorerPlaying ? 'Pause' : 'Play';
    var progressPercent = Math.round(((event.step + 1) / lesson.steps.length) * 100);
    return '<section class="client-desk-protocol-explorer" aria-labelledby="protocol-explorer-title">' +
      '<header class="client-desk-explorer-header"><div class="client-desk-explorer-brand"><span class="client-desk-explorer-brand-mark" aria-hidden="true">BS</span><div><p>BACKSPACE · STUDENT LAB</p><h2 id="protocol-explorer-title">Protocol Explorer</h2><span>Learn how the internet works</span></div></div><div class="client-desk-explorer-osi"><span>OSI LAYER</span>' + layerMarkup + '</div><div class="client-desk-explorer-search"><label for="explorerProtocolSearch">Search protocols <kbd>Ctrl K</kbd></label><input id="explorerProtocolSearch" type="search" data-explorer-search placeholder="Search protocol or concept" value="' + escapeHtml(studentCourseState.explorerSearch) + '"></div></header>' +
      '<nav class="client-desk-explorer-jump-links" aria-label="Lab sections"><a href="#explorer-protocols">Protocols</a><a href="#explorer-lesson">Lesson workspace</a><a href="#explorer-packet-flow">Packet flow</a></nav>' +
      '<div class="client-desk-explorer-layout"><aside class="client-desk-explorer-sidebar" id="explorer-protocols"><div class="client-desk-explorer-sidebar-title"><h3>Internet protocols</h3><span data-explorer-count>' + explorerFilteredLessons().length + '</span></div><div class="client-desk-explorer-filters" role="group" aria-label="Filter protocol category">' + categoryMarkup + '</div><nav class="client-desk-explorer-protocol-list" data-explorer-protocol-list aria-label="Protocols">' + renderExplorerProtocolList() + '</nav><div class="client-desk-explorer-current-protocol"><p>' + escapeHtml(lesson.name) + ' · LAYER ' + lesson.layer + '</p><h4>' + escapeHtml(lesson.fullName) + '</h4><div class="client-desk-explorer-steps">' + stepList + '</div></div></aside>' +
      '<div class="client-desk-explorer-main" id="explorer-lesson"><div class="client-desk-explorer-canvas-toolbar"><div><strong>' + escapeHtml(lesson.name) + '</strong><span>' + escapeHtml(lesson.summary) + '</span><div class="client-desk-explorer-progress"><span>STEP ' + (event.step + 1) + ' OF ' + lesson.steps.length + '</span><span class="client-desk-explorer-progress-track" role="progressbar" aria-label="Lesson progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progressPercent + '" aria-valuetext="' + (event.step + 1) + ' of ' + lesson.steps.length + ' steps"><span style="width:' + progressPercent + '%"></span></span></div></div><div class="client-desk-explorer-view-toggle" role="group" aria-label="Visualization mode">' + viewButtons + '</div></div>' +
      '<div class="client-desk-explorer-workbench"><div class="client-desk-explorer-stage">' + stage + '</div>' + renderExplorerStepDetails(lesson, currentEvent) + '</div>' +
      '<div class="client-desk-explorer-controls"><label>Speed<select data-action="explorer-speed" aria-label="Playback speed"><option value="0.5" ' + (studentCourseState.explorerSpeed === 0.5 ? 'selected' : '') + '>0.5×</option><option value="1" ' + (studentCourseState.explorerSpeed === 1 ? 'selected' : '') + '>1×</option><option value="1.5" ' + (studentCourseState.explorerSpeed === 1.5 ? 'selected' : '') + '>1.5×</option><option value="2" ' + (studentCourseState.explorerSpeed === 2 ? 'selected' : '') + '>2×</option></select></label><button type="button" class="btn ghost" data-action="explorer-prev" ' + (currentEvent.index === 0 ? 'disabled' : '') + '>← Back</button><button type="button" class="btn" data-action="explorer-play" aria-pressed="' + studentCourseState.explorerPlaying + '">' + playLabel + '</button><button type="button" class="btn ghost" data-action="explorer-next" ' + (currentEvent.index === lesson.events.length - 1 ? 'disabled' : '') + '>Step →</button><button type="button" class="btn ghost" data-action="explorer-reset">Reset</button><span class="client-desk-explorer-event-count">Event ' + (currentEvent.index + 1) + ' / ' + lesson.events.length + '</span></div>' +
      renderExplorerPacketFlow(lesson, currentEvent) + '</div></div></section>';
  }

  function renderProtocolExplorerPage() {
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Visual learning lab</p><h2>Understand networking in motion</h2><p class="client-desk-footnote">Choose a protocol, follow each event in order, and watch the packet move along the highlighted network route. Use the step controls or select an event to inspect its purpose and packet details.</p></div></div>' +
      renderProtocolExplorer();
  }

  function studentChapterProgressKey() {
    return 'fixerctrl.student-curriculum-v1.' + (activeProfile ? activeProfile.id : 'guest');
  }

  function studentCompletedChapters() {
    try {
      var completed = JSON.parse(localStorage.getItem(studentChapterProgressKey()) || '[]');
      var chapterIds = networkCurriculum().map(function (chapter) { return chapter[0]; });
      return Array.isArray(completed) ? completed.filter(function (chapterId, index) {
        return chapterIds.indexOf(chapterId) !== -1 && completed.indexOf(chapterId) === index;
      }) : [];
    } catch (error) {
      return [];
    }
  }

  function saveStudentCompletedChapters(completed) {
    localStorage.setItem(studentChapterProgressKey(), JSON.stringify(completed));
  }

  function renderStudentDashboard() {
    var completed = studentCompletedChapters();
    var chapters = networkCurriculum();
    var domains = networkDomains();
    var percent = Math.round(completed.length / chapters.length * 100);
    var next = chapters.find(function (chapter) { return completed.indexOf(chapter[0]) === -1; });
    var domainProgress = domains.map(function (domain) {
      var total = chapters.filter(function (chapter) { return chapter[1] === domain[0]; }).length;
      var done = chapters.filter(function (chapter) { return chapter[1] === domain[0] && completed.indexOf(chapter[0]) !== -1; }).length;
      return '<article><span>' + escapeHtml(domain[1]) + '</span><strong>' + done + ' / ' + total + '</strong></article>';
    }).join('');
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Free launch access · N10-009</p><h2>CompTIA Network+</h2><p class="client-desk-footnote">A structured study path across all five exam domains, with searchable chapters, practice, references, and a visual protocol lab.</p></div><a class="btn" href="#portal-course" data-portal-page="course">Continue course</a></div>' +
      '<section class="client-desk-summary-strip" aria-label="Study summary"><article><span>Course progress</span><strong>' + percent + '%</strong></article><article><span>Chapters complete</span><strong>' + completed.length + ' / ' + chapters.length + '</strong></article><article><span>Practice questions</span><strong>' + networkPracticeQuestions().length + '</strong></article></section>' +
      '<section class="client-desk-card"><h3>Progress by exam domain</h3><div class="client-desk-summary-strip">' + domainProgress + '</div></section>' +
      renderStudentLabCard() +
      '<section class="client-desk-card"><h3>Continue studying</h3>' + (next
        ? '<p><strong>' + escapeHtml(next[0].replace('-', '.') + ' · ' + next[2]) + '</strong></p><p class="client-desk-footnote">' + escapeHtml(next[3]) + '</p><a class="btn ghost" href="#portal-course" data-portal-page="course" data-open-course-chapter="' + escapeHtml(next[0]) + '">Open next chapter</a>'
        : '<p>You have marked every chapter complete. Revisit a domain or use the knowledge check to keep practicing.</p><a class="btn ghost" href="#portal-course" data-portal-page="course" data-open-course-domain="all">Review all chapters</a>') + '</section>' +
      '<section class="client-desk-card"><h3>Suggested study loop</h3><ol><li>Read a chapter and explain the concept in your own words.</li><li>Use the Protocol Lab or subnetting practice to test your understanding.</li><li>Answer a scenario question, then review the linked explanation.</li><li>Mark the chapter complete only after you can explain its checkpoint.</li></ol></section>';
  }

  function renderStudentLabCard() {
    return '<section class="client-desk-card client-desk-student-lab-card"><div><p class="client-desk-kicker">Visual learning lab</p><h3>See a network request travel</h3><p>Follow DNS lookups, TCP handshakes, and secure connections one message at a time. The lab is an illustration; it does not send traffic from your device.</p></div><a class="btn" href="#portal-explorer" data-portal-page="explorer">Open Protocol Lab</a></section>';
  }

  function renderCourseVisual(chapterId) {
    var visual = {
      '1-1': ['encapsulation', 'Encapsulation through the four TCP/IP layers',
        '<rect x="62" y="20" width="276" height="40" rx="5"/><rect x="62" y="75" width="276" height="40" rx="5"/><rect x="62" y="130" width="276" height="40" rx="5"/><rect x="62" y="185" width="276" height="40" rx="5"/>' +
        '<text x="200" y="45">Application data</text><text x="200" y="100">Transport segment · ports</text><text x="200" y="155">IP packet · addresses</text><text x="200" y="210">Link frame · local delivery</text>' +
        '<path d="M200 61v11m-5-5 5 5 5-5M200 116v11m-5-5 5 5 5-5M200 171v11m-5-5 5 5 5-5"/>' ],
      '1-4': ['subnet', 'An IPv4 /27 subnet divides network and host addresses',
        '<rect x="30" y="50" width="110" height="70" rx="5"/><rect x="140" y="50" width="220" height="70" rx="5"/>' +
        '<text x="85" y="77">Network ID</text><text x="85" y="101">192.168.10.32</text><text x="250" y="77">Usable host range</text><text x="250" y="101">.33 – .62</text>' +
        '<path d="M140 35v100M30 145h330"/><text x="85" y="165">Network address</text><text x="300" y="165">Broadcast .63</text>' ],
      '2-1': ['routing', 'A router chooses the most specific matching route',
        '<rect x="20" y="75" width="95" height="54" rx="6"/><rect x="152" y="64" width="104" height="76" rx="8"/><rect x="295" y="75" width="95" height="54" rx="6"/>' +
        '<text x="67" y="98">Source host</text><text x="204" y="94">Router</text><text x="204" y="116">route lookup</text><text x="342" y="98">Destination</text>' +
        '<path d="M115 102h34m-6-5 6 5-6 5M256 102h33m-6-5 6 5-6 5"/><text x="204" y="172">/24 match wins over 0.0.0.0/0</text>' ],
      '2-3': ['vlans', 'VLANs separate Layer 2 networks; routing connects them',
        '<rect x="24" y="32" width="112" height="48" rx="6"/><rect x="24" y="137" width="112" height="48" rx="6"/><rect x="166" y="82" width="95" height="56" rx="7"/><rect x="293" y="82" width="100" height="56" rx="7"/>' +
        '<text x="80" y="52">PC · VLAN 10</text><text x="80" y="68">Access port</text><text x="80" y="157">Printer · VLAN 20</text><text x="80" y="173">Access port</text><text x="213" y="105">Switch</text><text x="213" y="123">802.1Q trunk</text><text x="343" y="105">Layer 3</text><text x="343" y="123">gateway</text>' +
        '<path d="M136 56h15v54h12m-27 51h15v-54h12m95 0h32"/>' ],
      '3-5': ['services', 'DHCP configures a client before it uses DNS',
        '<rect x="20" y="78" width="90" height="56" rx="6"/><rect x="148" y="30" width="110" height="56" rx="6"/><rect x="148" y="126" width="110" height="56" rx="6"/><rect x="296" y="78" width="94" height="56" rx="6"/>' +
        '<text x="65" y="101">New client</text><text x="65" y="119">no address</text><text x="203" y="53">DHCP</text><text x="203" y="71">lease + options</text><text x="203" y="149">DNS</text><text x="203" y="167">name → address</text><text x="343" y="101">Network</text><text x="343" y="119">service</text>' +
        '<path d="M110 91h27l8-33m-8 33 8 66m110-96h26l15 39m-15 57 15-39"/>' ],
      '5-1': ['troubleshooting', 'A repeatable troubleshooting loop tests evidence before changing the network',
        '<rect x="20" y="40" width="108" height="48" rx="6"/><rect x="155" y="40" width="108" height="48" rx="6"/><rect x="290" y="40" width="108" height="48" rx="6"/><rect x="290" y="132" width="108" height="48" rx="6"/><rect x="155" y="132" width="108" height="48" rx="6"/><rect x="20" y="132" width="108" height="48" rx="6"/>' +
        '<text x="74" y="69">Identify</text><text x="209" y="69">Theory</text><text x="344" y="69">Test</text><text x="344" y="161">Plan + fix</text><text x="209" y="161">Verify</text><text x="74" y="161">Document</text>' +
        '<path d="M128 64h23m-6-5 6 5-6 5m112 0h23m-6-5 6 5-6 5m54 24v39m-5-6 5 6 5-6m-113 0h-23m6 5-6-5 6-5m-112 0H98m6 5-6-5 6-5m-54-39V93m5 6-5-6-5 6"/>' ]
    }[chapterId];
    if (!visual) return '';
    return '<figure class="client-desk-course-visual"><svg viewBox="0 0 410 220" role="img" aria-labelledby="course-visual-' + visual[0] + '-title"><title id="course-visual-' + visual[0] + '-title">' + visual[1] + '</title><g class="client-desk-course-visual-shapes">' + visual[2] + '</g></svg><figcaption>' + visual[1] + '</figcaption></figure>';
  }

  function renderStudentCourse() {
    var domains = networkDomains();
    var chapters = networkCurriculum();
    var completed = studentCompletedChapters();
    var domainFilters = [['all', 'All domains']].concat(domains.map(function (domain) {
      return [domain[0], domain[0] + ' · ' + domain[1] + ' (' + domain[2] + ')'];
    })).map(function (domain) {
      var selected = studentCourseState.courseDomain === domain[0];
      return '<button type="button" class="client-desk-course-filter' + (selected ? ' is-active' : '') + '" data-action="course-domain" data-course-domain="' + escapeHtml(domain[0]) + '" aria-pressed="' + selected + '">' + escapeHtml(domain[1]) + '</button>';
    }).join('');
    var cards = chapters.map(function (chapter) {
      var domain = domains.find(function (item) { return item[0] === chapter[1]; });
      var done = completed.indexOf(chapter[0]) !== -1;
      var open = studentCourseState.selectedCourseChapter === chapter[0];
      return '<article class="client-desk-card client-desk-course-chapter" data-course-chapter="' + escapeHtml(chapter[0]) + '" data-course-domain="' + escapeHtml(chapter[1]) + '"><div class="client-desk-service-card-heading"><div><p class="client-desk-kicker">Objective ' + escapeHtml(chapter[0].replace('-', '.')) + ' · Domain ' + escapeHtml(domain[0]) + ': ' + escapeHtml(domain[1]) + ' (' + escapeHtml(domain[2]) + ')</p><h3>' + escapeHtml(chapter[2]) + '</h3><p>' + escapeHtml(chapter[3]) + '</p></div><strong>' + (done ? 'Completed' : 'In study path') + '</strong></div><details class="client-desk-course-lesson"' + (open ? ' open' : '') + '><summary>Open lesson and mastery checkpoint</summary><div class="client-desk-course-lesson-content"><section><h4>Core concepts</h4><p>' + escapeHtml(chapter[4]) + '</p></section>' + renderCourseVisual(chapter[0]) + '<section class="client-desk-course-checkpoint"><h4>Apply it</h4><p>' + escapeHtml(chapter[5]) + '</p><details><summary>Reveal the answer guide</summary><p>' + escapeHtml(chapter[6]) + '</p></details></section></div></details><button class="btn ' + (done ? 'ghost' : '') + '" type="button" data-action="toggle-chapter" data-chapter-id="' + escapeHtml(chapter[0]) + '">' + (done ? 'Mark incomplete' : 'Mark chapter complete') + '</button></article>';
    }).join('');
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">CompTIA Network+ N10-009 · ' + chapters.length + ' original study chapters</p><h2>Learning Course</h2><p class="client-desk-footnote">Start with network fundamentals, then build through implementation, operations, security, and troubleshooting. Search by topic or objective, filter by exam domain, and open a lesson for its learning goal, explanation, visual aid, and mastery checkpoint.</p></div></div>' +
      '<section class="client-desk-course-toolbar"><div class="field"><label class="client-desk-label" for="courseChapterSearch">Search chapters</label><input id="courseChapterSearch" type="search" data-course-search placeholder="Try subnetting, VLAN, DNS, wireless, or troubleshooting" value="' + escapeHtml(studentCourseState.courseQuery) + '"></div><div class="client-desk-course-filters" role="group" aria-label="Filter chapters by exam domain">' + domainFilters + '</div><p class="client-desk-form-status" data-course-count aria-live="polite">' + chapters.length + ' chapters</p></section>' +
      '<p class="client-desk-empty" data-course-empty hidden>No chapters match. Try a broader search or choose All domains.</p><div class="client-desk-study-layout" data-course-chapters>' + cards + '</div>' +
      '<p class="client-desk-footnote">The chapter labels are an original study map aligned to the public N10-009 domain blueprint, not official CompTIA objective text. Confirm the current objectives with CompTIA.</p>';
  }

  function applyStudentCourseFilters() {
    if (!portalRoot) return;
    var query = studentCourseState.courseQuery.trim().toLowerCase();
    var cards = portalRoot.querySelectorAll('[data-course-chapter]');
    var visible = 0;
    cards.forEach(function (card) {
      var matchesDomain = studentCourseState.courseDomain === 'all' || card.dataset.courseDomain === studentCourseState.courseDomain;
      var matchesText = !query || card.textContent.toLowerCase().includes(query);
      card.hidden = !matchesDomain || !matchesText;
      if (!card.hidden) visible++;
    });
    var count = portalRoot.querySelector('[data-course-count]');
    var empty = portalRoot.querySelector('[data-course-empty]');
    if (count) count.textContent = visible + ' of ' + cards.length + ' chapters';
    if (empty) empty.hidden = visible > 0;
  }

  function applyStudyResourceSearch(query) {
    if (!portalRoot) return;
    var normalized = query.trim().toLowerCase();
    var sections = portalRoot.querySelectorAll('[data-study-section]');
    var visible = 0;
    sections.forEach(function (section) {
      section.hidden = Boolean(normalized) && !section.textContent.toLowerCase().includes(normalized);
      if (!section.hidden) visible++;
    });
    var count = portalRoot.querySelector('[data-resource-count]');
    var empty = portalRoot.querySelector('[data-resource-empty]');
    if (count) count.textContent = visible + ' of ' + sections.length + ' reference sections';
    if (empty) empty.hidden = visible > 0;
  }

  function networkPracticeQuestions() {
    return [
      ['A workstation can reach devices on its LAN but not remote networks. Which setting should you check first?', ['Default gateway', 'DNS suffix', 'Screen resolution', 'Loopback address'], 0, 'The default gateway forwards traffic to other IP networks.', '5-5'],
      ['Which device forwards traffic between IP subnets?', ['Hub', 'Layer 2 switch', 'Router', 'Repeater'], 2, 'Routers make forwarding decisions using Layer 3 addresses and routing information.', '1-3'],
      ['A user enters a hostname and receives the wrong IP address. Which service is the most likely cause?', ['DHCP', 'DNS', 'NTP', 'SNMP'], 1, 'DNS resolves hostnames to records such as IPv4 A and IPv6 AAAA addresses.', '5-6'],
      ['How many usable host addresses are in a typical IPv4 /27 subnet?', ['14', '30', '32', '62'], 1, 'A /27 leaves 5 host bits: 2^5 addresses, minus network and broadcast, gives 30 usable hosts.', '1-4'],
      ['Which protocol automatically leases IP configuration to clients?', ['DHCP', 'DNS', 'SSH', 'LDAP'], 0, 'DHCP provides settings such as an address, mask, gateway, and DNS servers.', '3-5'],
      ['Which Wi-Fi security option is the strongest choice here for a modern personal network?', ['WEP', 'WPA (TKIP)', 'WPA2/WPA3 with AES', 'Open authentication'], 2, 'Use modern WPA2 or WPA3 with AES; WEP and TKIP are obsolete and open networks lack link encryption.', '2-6'],
      ['A technician needs encrypted command-line administration of a network device. Which protocol should be used?', ['Telnet', 'FTP', 'SSH', 'TFTP'], 2, 'SSH encrypts remote terminal sessions; Telnet sends data without encryption.', '1-6'],
      ['Which cable type is least susceptible to electromagnetic interference over long distances?', ['Unshielded copper', 'Multimode fiber', 'Single-mode fiber', 'Coaxial patch cable'], 2, 'Single-mode fiber carries light over long distances and is immune to electromagnetic interference.', '1-7'],
      ['Users report intermittent slowness. Which measurement helps establish normal network behavior for comparison?', ['Baseline', 'VLAN ID', 'Default route', 'MTU only'], 0, 'A performance baseline records normal behavior so changes and anomalies can be identified.', '3-2'],
      ['A host has an APIPA address beginning with 169.254. Which service should you investigate?', ['DHCP', 'NTP', 'SMTP', 'SNMP'], 0, 'An IPv4 link-local/APIPA address commonly indicates the host did not receive a DHCP lease.', '1-4'],
      ['Which command-line tool is best suited to test basic reachability and round-trip time?', ['ping', 'net use', 'format', 'nslookup'], 0, 'Ping uses ICMP echo messages to test reachability and report round-trip time when permitted.', '5-2'],
      ['After implementing a network fix, what should the technician do next?', ['Close the ticket immediately', 'Verify full functionality and document the result', 'Change unrelated settings', 'Skip the user confirmation'], 1, 'Troubleshooting concludes with verification, user confirmation where appropriate, and documentation.', '5-1'],
      ['A router has a default route and a more specific matching route. Which one is used?', ['The default route always wins', 'The route with the longest matching prefix', 'The route with the oldest timestamp', 'The route with the highest interface number'], 1, 'Routers use longest-prefix match before comparing route preference among routes for the same prefix.', '2-1'],
      ['Two switches need to carry traffic for several VLANs over one link. Which port configuration is appropriate?', ['Access port in one VLAN', '802.1Q trunk', 'SPAN destination', 'Disabled port'], 1, 'An 802.1Q trunk carries tagged traffic for multiple allowed VLANs between network devices.', '2-3'],
      ['A recovery plan targets service restoration within 45 minutes and permits at most 10 minutes of data loss. What is the RPO?', ['45 minutes', '10 minutes', '55 minutes', 'One hour'], 1, 'RPO is the acceptable data-loss interval; the 45-minute restoration target is the RTO.', '3-4'],
      ['A user passes authentication but is denied access to a file server. Which AAA function defines what the user may access?', ['Accounting', 'Authorization', 'Address resolution', 'Association'], 1, 'Authorization maps an authenticated identity to permitted resources and actions.', '4-4'],
      ['Employees see a familiar Wi-Fi name, but the access point is not in the approved inventory. Which threat should be investigated?', ['Evil-twin access point', 'VLAN pruning', 'Route aggregation', 'Link aggregation'], 0, 'An evil-twin AP imitates a trusted network name to attract clients; verify identity and report it.', '4-2'],
      ['A planned firmware upgrade fails and disrupts a switch. Which change-management preparation most directly supports recovery?', ['A documented rollback plan and known-good configuration backup', 'A larger guest VLAN', 'A new DNS suffix', 'Disabling all system logs'], 0, 'A rollback plan and verified backup allow a controlled return to the last known-good state.', '3-3'],
      ['Nearby access points share overlapping channels and users experience poor wireless throughput. What should the technician do?', ['Run a site survey and improve channel reuse', 'Increase every AP to maximum power', 'Disable encryption', 'Replace the default gateway'], 0, 'A survey helps identify co-channel interference and informs channel, width, and power planning.', '2-5'],
      ['A packet capture is needed to diagnose an approved company network issue. What is the best practice?', ['Capture only with authorization and protect the data', 'Capture every user indefinitely', 'Publish the capture for convenience', 'Disable endpoint security first'], 0, 'Packet captures can contain sensitive data; get authorization, minimize scope, and protect retention and access.', '5-2'],
      ['A VLAN was created for a sensitive server, but users from every subnet can still connect. What control is missing?', ['Layer 3 firewall or access-control policy', 'A different SSID name', 'An additional patch panel', 'A larger DHCP lease time'], 0, 'VLANs separate Layer 2 broadcast domains; routed traffic still needs policy enforcement.', '4-5']
    ];
  }

  function renderPractice() {
    var questions = networkPracticeQuestions();
    var questionMarkup = questions.map(function (question, index) {
      var answer = studentCourseState.quizAnswers[index];
      var options = question[1].map(function (option, optionIndex) {
        var correct = studentCourseState.quizSubmitted && optionIndex === question[2];
        var incorrect = studentCourseState.quizSubmitted && answer === optionIndex && optionIndex !== question[2];
        return '<label class="client-desk-checkline' + (correct ? ' is-correct' : '') + (incorrect ? ' is-incorrect' : '') + '"><input type="radio" name="practice-' + index + '" value="' + optionIndex + '" ' + (answer === optionIndex ? 'checked' : '') + (studentCourseState.quizSubmitted ? ' disabled' : '') + '> ' + escapeHtml(option) + '</label>';
      }).join('');
      var explanation = studentCourseState.quizSubmitted
        ? '<p class="client-desk-footnote">' + escapeHtml(question[3]) + '</p><a href="#portal-course" data-portal-page="course" data-open-course-chapter="' + escapeHtml(question[4]) + '">Review chapter ' + escapeHtml(question[4].replace('-', '.')) + '</a>'
        : '';
      return '<article class="client-desk-card"><h3>' + (index + 1) + '. ' + escapeHtml(question[0]) + '</h3>' + options + explanation + '</article>';
    }).join('');
    var score = 0;
    if (studentCourseState.quizSubmitted) {
      questions.forEach(function (question, index) { if (studentCourseState.quizAnswers[index] === question[2]) score++; });
    }
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Practice tools · ' + questions.length + ' original questions</p><h2>Knowledge Check</h2><p class="client-desk-footnote">Answer scenario questions across all five exam domains. After submitting, review each explanation and jump straight to its related chapter.</p></div></div>' +
      '<form data-action="practice-quiz" class="client-desk-study-layout">' + questionMarkup + '<button class="btn" type="submit" ' + (studentCourseState.quizSubmitted ? 'disabled' : '') + '>Submit answers</button><p class="client-desk-form-status" data-portal-status aria-live="polite">' + (studentCourseState.quizSubmitted ? 'Score: ' + score + ' / ' + questions.length : '') + '</p></form>' +
      '<section class="client-desk-card"><h3>Subnetting Visualizer</h3><p class="client-desk-footnote">Enter an IPv4 address and prefix. The highlighted bits show which bits identify the network and which remain for hosts.</p><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="ipv4Address">IPv4 address</label><input id="ipv4Address" name="ipv4Address" type="text" placeholder="192.168.10.45"></div><div class="field"><label class="client-desk-label" for="cidrPrefix">Prefix length</label><input id="cidrPrefix" name="cidrPrefix" type="number" min="1" max="32" value="24"></div></div><button class="btn ghost" type="button" data-action="calculate-subnet">Visualize subnet</button><div data-subnet-result class="client-desk-subnet-result" aria-live="polite"></div></section>';
  }

  function renderStudyTable(headers, rows) {
    return '<div class="client-desk-study-table-wrap"><table class="client-desk-study-table"><thead><tr>' + headers.map(function (header) {
      return '<th scope="col">' + escapeHtml(header) + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (row) {
      return '<tr>' + row.map(function (cell) { return '<td>' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }

  function renderResources() {
    var flashcards = [
      ['DNS', 'Resolves hostnames to records such as A (IPv4), AAAA (IPv6), and MX (mail exchange).'],
      ['DHCP', 'Leases IP configuration to clients; DORA is Discover, Offer, Request, Acknowledge.'],
      ['Default gateway', 'The local router address a host uses to reach a different IP subnet.'],
      ['Subnet mask', 'Separates network bits from host bits; the prefix length counts the network bits.'],
      ['ARP', 'Maps a known local IPv4 address to a MAC address on the local link.'],
      ['NDP', 'IPv6 Neighbor Discovery handles neighbor and router discovery; it replaces ARP functions.'],
      ['VLAN', 'A logical Layer 2 broadcast domain; inter-VLAN communication requires Layer 3 routing.'],
      ['Trunk port', 'Carries traffic for multiple VLANs between network devices, commonly using 802.1Q tags.'],
      ['STP', 'Spanning Tree Protocol prevents Layer 2 loops by blocking redundant paths.'],
      ['NAT', 'Translates address information between networks; PAT lets many private hosts share an address.'],
      ['MTU', 'The largest packet/frame payload a link supports; mismatches can cause fragmentation or drops.'],
      ['PoE', 'Power over Ethernet supplies compatible devices such as access points and phones over copper.'],
      ['SSID', 'The advertised or configured name of a wireless network.'],
      ['RADIUS', 'Centralized AAA service commonly used for network access authentication.'],
      ['SNMP', 'Monitors and manages network devices; use secure SNMPv3 where supported.'],
      ['Syslog', 'Standard message logging used to collect and review device events.'],
      ['RTO / RPO', 'Recovery Time Objective is the target restore time; Recovery Point Objective is acceptable data loss.'],
      ['Zero trust', 'Continuously verify identity and access; do not treat network location alone as trust.']
    ];
    var examDomains = [
      ['Networking Concepts', '23%', 'OSI/TCP-IP, addressing, ports, services, cloud concepts'],
      ['Network Implementation', '20%', 'Cabling, switching, routing, wireless, physical installations'],
      ['Network Operations', '19%', 'Documentation, monitoring, configuration, availability, recovery'],
      ['Network Security', '14%', 'Segmentation, access control, hardening, common threats'],
      ['Network Troubleshooting', '24%', 'Methodology, tools, symptoms, and corrective actions']
    ];
    var ports = [
      ['20/21', 'FTP data/control', 'TCP', 'File transfer; plaintext unless secured separately'],
      ['22', 'SSH / SFTP', 'TCP', 'Encrypted administration and file transfer'],
      ['23', 'Telnet', 'TCP', 'Unencrypted remote terminal; avoid for administration'],
      ['25', 'SMTP', 'TCP', 'Mail transfer between servers'],
      ['53', 'DNS', 'TCP/UDP', 'Name resolution; UDP common, TCP also used'],
      ['67/68', 'DHCPv4', 'UDP', 'Server/client address configuration'],
      ['69', 'TFTP', 'UDP', 'Simple file transfer, no authentication'],
      ['80', 'HTTP', 'TCP', 'Web traffic without transport encryption'],
      ['110', 'POP3', 'TCP', 'Mail retrieval'],
      ['123', 'NTP', 'UDP', 'Clock synchronization'],
      ['137/138', 'NetBIOS name/datagram', 'UDP', 'Legacy name service and datagram support'],
      ['139', 'NetBIOS session service', 'TCP', 'Legacy session service, often associated with SMB'],
      ['143', 'IMAP', 'TCP', 'Mail access and synchronization'],
      ['161/162', 'SNMP', 'UDP', 'Queries / traps and notifications'],
      ['179', 'BGP', 'TCP', 'Routing between autonomous systems'],
      ['389', 'LDAP', 'TCP/UDP', 'Directory access'],
      ['443', 'HTTPS', 'TCP', 'Encrypted web traffic'],
      ['445', 'SMB', 'TCP', 'Windows file and printer sharing'],
      ['500', 'IKE / ISAKMP', 'UDP', 'IPsec security association negotiation'],
      ['514', 'Syslog', 'UDP (common)', 'Log message delivery; implementations may support TCP/TLS'],
      ['587', 'SMTP submission', 'TCP', 'Client mail submission'],
      ['636', 'LDAPS', 'TCP', 'LDAP over TLS'],
      ['1433', 'Microsoft SQL Server', 'TCP', 'Common database listener port'],
      ['1521', 'Oracle Database', 'TCP', 'Common database listener port'],
      ['1723', 'PPTP', 'TCP', 'Legacy VPN control; avoid where modern alternatives are available'],
      ['3306', 'MySQL', 'TCP', 'Common database listener port'],
      ['4500', 'IPsec NAT-T', 'UDP', 'IPsec traffic through NAT'],
      ['993/995', 'IMAPS / POP3S', 'TCP', 'Encrypted mail access / retrieval'],
      ['1812/1813', 'RADIUS', 'UDP', 'Authentication / accounting'],
      ['5060/5061', 'SIP', 'TCP/UDP', 'Session setup; 5061 commonly uses TLS'],
      ['3389', 'RDP', 'TCP/UDP', 'Remote Desktop']
    ];
    var wireless = [
      ['802.11a', '5 GHz', 'Up to 54 Mbps', 'Legacy; OFDM'],
      ['802.11b', '2.4 GHz', 'Up to 11 Mbps', 'Legacy; longer reach, more interference'],
      ['802.11g', '2.4 GHz', 'Up to 54 Mbps', 'Legacy; backward-compatible with 802.11b'],
      ['802.11n (Wi-Fi 4)', '2.4 / 5 GHz', 'Up to 600 Mbps', 'MIMO; channel bonding'],
      ['802.11ac (Wi-Fi 5)', '5 GHz', 'Multi-gigabit theoretical', 'Wider channels; MU-MIMO in later waves'],
      ['802.11ax (Wi-Fi 6/6E)', '2.4 / 5 / 6 GHz', 'Higher efficiency', 'OFDMA; 6E adds 6 GHz band support'],
      ['802.11be (Wi-Fi 7)', '2.4 / 5 / 6 GHz', 'Very high throughput', 'Multi-Link Operation; newer generation']
    ];
    var media = [
      ['Cat 5e / Cat 6 copper', 'RJ-45 / 8P8C', 'Ethernet access links; distance and speed depend on category and installation'],
      ['Single-mode fiber', 'LC / SC', 'Long-distance, high-bandwidth links; narrow light path'],
      ['Multimode fiber', 'LC / SC', 'Shorter building/campus links; larger core'],
      ['Coaxial', 'F-type / BNC', 'Cable broadband and some legacy video/network uses'],
      ['Plenum-rated cable', 'Varies', 'Jacket material suited to plenum spaces; follow local fire/building code'],
      ['Straight-through / crossover', 'RJ-45 / 8P8C', 'Modern auto-MDI/MDIX often removes the need for crossover']
    ];
    var tools = [
      ['ipconfig / ifconfig / ip', 'Inspect local address and interface configuration'],
      ['ping', 'Test reachability and round-trip time with ICMP (when allowed)'],
      ['tracert / traceroute', 'Show the routed path and where responses stop'],
      ['nslookup / dig', 'Query DNS records and troubleshoot name resolution'],
      ['arp -a / ip neigh', 'Inspect IPv4/neighbor address-to-MAC mappings'],
      ['route / ip route', 'Inspect the local routing table and default route'],
      ['netstat / ss', 'Inspect connections, listening ports, and socket state'],
      ['Wireshark / tcpdump', 'Capture packets for protocol-level analysis; capture only with authorization']
    ];
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Quick reference</p><h2>Study Resources</h2><p class="client-desk-footnote">Search the reference tables, field tools, troubleshooting process, and core concepts.</p></div></div>' +
      '<section class="client-desk-resource-search"><div class="field"><label class="client-desk-label" for="studyResourceSearch">Search study resources</label><input id="studyResourceSearch" type="search" data-study-search placeholder="Try port 443, WPA3, fiber, ping, or DNS"></div><p class="client-desk-form-status" data-resource-count aria-live="polite">7 of 7 reference sections</p></section><p class="client-desk-empty" data-resource-empty hidden>No resource sections match. Try another term.</p>' +
      '<section class="client-desk-card" data-study-section><h3>Exam blueprint</h3><p class="client-desk-footnote">Use these domain weights to balance revision; always compare with the current official exam objectives.</p>' + renderStudyTable(['Domain', 'Approx. weight', 'What to review'], examDomains) + '</section>' +
      '<section class="client-desk-card" data-study-section><h3>Ports and protocols</h3><p class="client-desk-footnote">Memorize the service, transport, and why a technician would encounter each port.</p>' + renderStudyTable(['Port', 'Service', 'Transport', 'Purpose / exam note'], ports) + '</section>' +
      '<section class="client-desk-card" data-study-section><h3>Wireless standards</h3>' + renderStudyTable(['Standard', 'Band', 'Performance', 'Key idea'], wireless) + '</section>' +
      '<section class="client-desk-card" data-study-section><h3>Cabling and media</h3>' + renderStudyTable(['Media', 'Connector / type', 'Practical use'], media) + '</section>' +
      '<section class="client-desk-card" data-study-section><h3>Field tools</h3><p class="client-desk-footnote">Choose the least disruptive tool that can confirm or isolate the fault.</p>' + renderStudyTable(['Tool', 'Use'], tools) + '</section>' +
      '<section class="client-desk-card" data-study-section><h3>Troubleshooting workflow</h3><ol><li><strong>Identify</strong> the problem: gather symptoms, affected users, and recent changes.</li><li><strong>Establish a theory</strong> of probable cause, starting with the simplest likely cause.</li><li><strong>Test the theory</strong>; if it is wrong, make a new theory or escalate.</li><li><strong>Plan</strong> the fix, assess impact, and obtain approval when needed.</li><li><strong>Implement</strong> the solution or escalate with evidence.</li><li><strong>Verify</strong> full functionality and apply preventive measures where appropriate.</li><li><strong>Document</strong> findings, actions, outcomes, and lessons learned.</li></ol></section>' +
      '<section class="client-desk-card" data-study-section><h3>Core concepts</h3><div class="client-desk-service-grid">' + flashcards.map(function (card) {
        return '<details class="client-desk-card"><summary><strong>' + escapeHtml(card[0]) + '</strong></summary><p>' + escapeHtml(card[1]) + '</p></details>';
      }).join('') + '</div></section>' +
      '<p class="client-desk-footnote">Study aid only; this portal is not affiliated with or endorsed by CompTIA. Confirm the current objectives and exam details on <a href="https://www.comptia.org/en-us/certifications/network/" target="_blank" rel="noopener noreferrer">CompTIA’s official Network+ page</a>.</p>';
  }

  function renderStudentProgress() {
    var completed = studentCompletedChapters();
    var chapters = networkCurriculum();
    var domains = networkDomains();
    var percent = Math.round(completed.length / chapters.length * 100);
    var domainRows = domains.map(function (domain) {
      var domainChapters = chapters.filter(function (chapter) { return chapter[1] === domain[0]; });
      var done = domainChapters.filter(function (chapter) { return completed.indexOf(chapter[0]) !== -1; }).length;
      var domainPercent = domainChapters.length ? Math.round(done / domainChapters.length * 100) : 0;
      return [domain[1], domain[2], done + ' / ' + domainChapters.length, domainPercent + '%'];
    });
    var nextChapter = chapters.find(function (chapter) { return completed.indexOf(chapter[0]) === -1; });
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Readiness dashboard</p><h2>Study Progress</h2><p class="client-desk-footnote">Track chapter completion by exam domain and jump back to any area for review.</p></div></div>' +
      '<section class="client-desk-card"><h3>' + percent + '% course complete · ' + completed.length + ' of ' + chapters.length + ' chapters</h3><div class="client-desk-progress-track" role="progressbar" aria-valuenow="' + percent + '" aria-valuemin="0" aria-valuemax="100" aria-label="Course completion"><span style="width:' + percent + '%"></span></div><p class="client-desk-footnote">Chapter completion is stored in this browser for your signed-in student profile.</p></section>' +
      '<section class="client-desk-card"><h3>Progress by exam domain</h3>' + renderStudyTable(['Domain', 'Exam weight', 'Chapters complete', 'Progress'], domainRows) + '<div class="client-desk-progress-domain-links">' + domains.map(function (domain) {
        return '<a class="btn ghost" href="#portal-course" data-portal-page="course" data-open-course-domain="' + escapeHtml(domain[0]) + '">Review ' + escapeHtml(domain[1]) + '</a>';
      }).join('') + '</div></section>' +
      '<section class="client-desk-card"><h3>Next incomplete chapter</h3>' + (nextChapter
        ? '<p><strong>' + escapeHtml(nextChapter[0].replace('-', '.') + ' · ' + nextChapter[2]) + '</strong></p><a class="btn" href="#portal-course" data-portal-page="course" data-open-course-chapter="' + escapeHtml(nextChapter[0]) + '">Continue studying</a>'
        : '<p>You have marked every chapter complete. Revisit any chapter or use practice questions to maintain readiness.</p>') + '</section>';
  }

  function renderDashboard() {
    var openProjectIds = Array.prototype.map.call(portalRoot.querySelectorAll('details[data-project-details][open]'), function (element) {
      return element.dataset.projectId;
    });
    var openUiStates = Array.prototype.map.call(portalRoot.querySelectorAll('details[data-ui-state][open]'), function (element) {
      return element.dataset.uiState;
    });
    var owner = activeProfile.role === 'owner';
    var freelancer = activeProfile.role === 'freelancer';
    var student = activeProfile.role === 'student';
    var onDashboard = currentPortalPage === 'dashboard';
    var displayName = activeProfile.display_name || activeProfile.email || 'Client';
    var attention = onDashboard ? renderAttentionPanel() : '';
    var clientWidget = onDashboard && !owner && !freelancer
      ? '<section class="client-desk-dashboard-widget" data-dashboard-widget="project-progress"><div class="client-desk-section-head"><h2>Project snapshot</h2><a href="#portal-projects" data-portal-page="projects">All projects</a></div>' + (projectCache.length ? projectCache.slice(0, 1).map(function (project) {
        var latestProjectEvent = projectEvents(project.id).slice().sort(function (left, right) {
          return new Date(right.created_at) - new Date(left.created_at);
        })[0];
        var stages = projectStages(project.id);
        var currentStage = currentProjectStage(project.id);
        var stageMessage = currentStage ? 'Current stage: ' + stageDisplayName(currentStage)
          : stages.length ? 'All project stages are complete.' : 'Project stages have not been added yet.';
        return '<p><strong>' + escapeHtml(project.title) + '</strong></p><p class="client-desk-footnote">' + escapeHtml(stageMessage) + '</p>' +
          (latestProjectEvent ? '<p class="client-desk-footnote"><strong>Latest update:</strong> ' + escapeHtml(clientEventTitle(latestProjectEvent)) + ' / ' + escapeHtml(dateLabel(latestProjectEvent.created_at)) + '</p>' : '<p class="client-desk-footnote">Updates will appear here as work progresses.</p>') +
          '<div class="client-desk-client-shortcuts"><a class="btn ghost" href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="deliverables">Track project</a><a class="btn ghost" href="#portal-messages" data-portal-page="messages">View messages</a></div>';
      }).join('') : '<p class="client-desk-footnote">No active projects yet. Browse services to request a quote and get started.</p>') + '</section>'
      : '';
    var staffWidget = onDashboard && freelancer
      ? '<section class="client-desk-dashboard-widget" data-dashboard-widget="today-tasks"><div class="client-desk-section-head"><h2>Today’s Tasks</h2><a href="#portal-tasks" data-portal-page="tasks">View Tasks</a></div><p>' + (relatedData.steps || []).filter(function (step) { return step.owner_id === activeProfile.id && step.status !== 'done' && step.due_at && new Date(step.due_at).toDateString() === new Date().toDateString(); }).length + ' tasks due today</p><p class="client-desk-footnote">Assigned tasks are listed in My Tasks.</p></section>' +
        '<section class="client-desk-dashboard-widget" data-dashboard-widget="deadlines-week"><h2>Deadlines This Week</h2><p>' + (relatedData.steps || []).filter(function (step) {
          if (step.owner_id !== activeProfile.id || step.status === 'done' || !step.due_at) return false;
          var days = (new Date(step.due_at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000;
          return days >= 0 && days < 7;
        }).length + ' assigned tasks</p></section>'
      : '';
    var ownerWidget = onDashboard && owner
      ? renderOwnerProgressSnapshot() + renderPipelineStatusOverview() + '<section class="client-desk-dashboard-widget" data-dashboard-widget="invoice-overview"><div class="client-desk-section-head"><h2>Invoice Overview</h2><a href="#portal-finance" data-portal-page="finance">Open finance</a></div><p>' + (relatedData.invoices || []).filter(function (invoice) { return ['sent', 'overdue'].indexOf(invoice.status) !== -1; }).length + ' invoices awaiting payment</p><p class="client-desk-footnote">Expense and cash-flow data are not available in the portal yet.</p></section>' + renderOwnerWorkloadWidget()
      : '';
    var clientTools = !owner && !freelancer
      ? renderAccountDeletion()
      : '';
    var roleGuidance = freelancer
      ? '<details class="client-desk-dashboard-tools"><summary>Access and Permissions</summary><p>You can view assigned projects, share client-visible progress updates, and add project files. Invoices, payment settings, private notes, and unassigned projects are not available to staff accounts.</p></details>'
      : !owner
        ? '<details class="client-desk-dashboard-tools"><summary>Service Price Guide</summary><ul><li>Landing page: R1,500–R3,000</li><li>Up to five website pages: R3,500–R7,500</li><li>Website updates: R250 per hour</li><li>Setup: from R500</li><li>Features: from R800</li></ul><p class="client-desk-footnote">IT and security work is quoted after review. These prices are estimates, not a quote. <a href="#/freelancer">View service details</a></p></details>'
        : '';
    var primaryAction = freelancer
      ? '<a class="btn" href="#portal-tasks" data-portal-page="tasks">View my tasks</a>'
      : owner
        ? '<a class="btn" href="#portal-projects" data-portal-page="projects">Review projects</a><a class="btn ghost" href="#portal-tasks" data-portal-page="tasks">Open task queue</a>'
        : '<a class="btn" href="#portal-services" data-portal-page="services">Browse services</a>';
    var dashboardDescription = owner ? 'Projects, team, and items to review.'
      : freelancer ? 'Your assignments and due dates.'
        : 'Your projects, updates, and next steps.';
    var dashboardContent = onDashboard
      ? '<div class="client-desk-dashboard-heading"><div><h2>Welcome back, ' + escapeHtml(displayName) + '</h2><p class="client-desk-footnote">' + dashboardDescription + '</p></div><div class="client-desk-dashboard-actions">' + primaryAction + '<button class="btn ghost" type="button" data-action="refresh" aria-label="Refresh workspace" title="Refresh workspace">Refresh</button></div></div>' +
        attention + renderSummaryStrip() + '<div class="client-desk-dashboard-widgets">' + clientWidget + staffWidget + ownerWidget + '</div>' + renderRecentUpdatesFeed() +
        '<p class="client-desk-form-status" data-portal-status aria-live="polite"></p>'
      : '';
    var projectPageContent = currentPortalPage === 'projects'
      ? '<div class="client-desk-page-heading' + (owner ? ' client-desk-project-page-heading' : '') + '"><div><p class="client-desk-kicker">' + (owner ? 'Project workspace' : 'Your work') + '</p><h2>Projects</h2><p class="client-desk-footnote">' + (owner ? 'Search and filter projects, then switch between the list and status board.' : 'See where your project stands and whether anything needs your attention.') + '</p></div>' + (owner ? renderProjectPipelineViewToggle() : '<a class="btn" href="#portal-services" data-portal-page="services">Browse services</a>') + '</div><p class="client-desk-form-status" data-portal-status aria-live="polite"></p>' + renderProjectPipelineFilters() + '<div id="clientDeskProjectResults">' + renderProjectPipelineResults() + '</div>'
      : currentPortalPage === 'tasks' && freelancer ? renderFreelancerTaskList() : '';
    var pageContent = dashboardContent;
    if (student && currentPortalPage === 'dashboard') pageContent = renderStudentDashboard();
    else if (student && currentPortalPage === 'course') pageContent = renderStudentCourse();
    else if (student && currentPortalPage === 'explorer') pageContent = renderProtocolExplorerPage();
    else if (student && currentPortalPage === 'practice') pageContent = renderPractice();
    else if (student && currentPortalPage === 'resources') pageContent = renderResources();
    else if (student && currentPortalPage === 'progress') pageContent = renderStudentProgress();
    else if (student && currentPortalPage === 'profile') pageContent = renderProfileEditor() + '<section class="client-desk-card"><h3>Free Student Access</h3><p>Your CompTIA Network+ practice environment is free during the launch period.</p><p class="client-desk-footnote">Exam fees and official CompTIA vouchers are not included and must be purchased separately.</p></section>';
    if (currentPortalPage === 'tasks' && owner) pageContent = renderOwnerTaskQueue();
    else if (currentPortalPage === 'projects' || currentPortalPage === 'tasks') pageContent = projectPageContent;
    else if (currentPortalPage === 'services' && activeProfile.role === 'customer') pageContent = renderServiceStore();
    else if (currentPortalPage === 'communication') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Staff workspace</p><h2>Team Communication</h2><p class="client-desk-footnote">Coordinate work in the group channel or continue a private conversation with a colleague.</p></div></div>' + renderTeamCommunication();
    else if (currentPortalPage === 'calendar') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Delivery schedule</p><h2>Calendar</h2><p class="client-desk-footnote">Find upcoming work, track deadlines, and open a day to review or update its tasks.</p></div></div><p class="client-desk-form-status" data-portal-status aria-live="polite"></p><div id="clientDeskCalendarHost">' + renderCalendar() + '</div>';
    else if (currentPortalPage === 'team' && owner) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">People and access</p><h2>Team Management</h2><p class="client-desk-footnote">Manage staff portal access and assign people to project teams.</p></div></div>' + renderFreelancerAccounts() + '<p><a href="#portal-communication" data-portal-page="communication">Open Team Communication</a></p>';
    else if (currentPortalPage === 'announcements' && owner) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Public updates</p><h2>Announcements</h2><p class="client-desk-footnote">Welcome visitors, share releases, or schedule a useful update.</p></div></div>' + renderAnnouncementManager();
    else if (currentPortalPage === 'clients' && owner) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Client relationships</p><h2>Clients</h2><p class="client-desk-footnote">Find a client and open their project workspace.</p></div></div>' + ((relatedData.profiles || []).filter(function (profile) { return profile.role === 'customer'; }).map(function (profile) {
      var projects = projectCache.filter(function (project) { return project.customer_id === profile.id; });
      return '<article class="client-desk-card"><h3>' + escapeHtml(profile.display_name || profile.email) + '</h3><p class="client-desk-footnote">' + escapeHtml(profile.email) + ' / ' + projects.length + ' projects</p>' + projects.map(function (project) { return '<a href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '">' + escapeHtml(project.title) + '</a>'; }).join('<br>') + '</article>';
    }).join('') || '<p class="client-desk-empty">Client accounts and projects will appear here.</p>');
    else if (currentPortalPage === 'finance' && owner) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Payments and invoices</p><h2>Finance</h2><p class="client-desk-footnote">Review outstanding invoices and payment-provider settings.</p></div></div>' + renderPaymentSettings() + '<section class="client-desk-finance-list"><h3>Project Invoices</h3>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h4>' + escapeHtml(project.title) + '</h4>' + renderInvoices(project) + '</article>'; }).join('') + '</section>';
    else if (currentPortalPage === 'analytics' && owner) pageContent = renderManagementAnalytics();
    else if (currentPortalPage === 'performance' && freelancer) pageContent = renderStaffAnalytics();
    else if (currentPortalPage === 'settings' && owner) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Workspace preferences</p><h2>Settings</h2><p class="client-desk-footnote">Control when the system may assign unclaimed requests automatically.</p></div></div>' + renderAutomaticAssignmentSettings() + renderDashboardCustomization();
    else if (currentPortalPage === 'documents') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">' + (freelancer ? 'Staff workspace' : owner ? 'People and files' : 'Shared files') + '</p><h2>Documents</h2><p class="client-desk-footnote">' + (freelancer ? 'Your agreement and private onboarding records are separate from client project files.' : owner ? 'Review private Staff documents and project files.' : 'Files shared on your projects.') + '</p></div></div>' +
      (freelancer ? renderStaffAgreementDocuments() + renderStaffPrivateDocumentsPage() : owner ? renderStaffPrivateDocumentsPage() : '') +
      (projectCache.length ? projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderFiles(project) + '</article>'; }).join('') : owner || freelancer ? '' : '<p class="client-desk-empty">No project documents are available yet.</p>');
    else if (currentPortalPage === 'messages' && !owner && !freelancer) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Project conversations</p><h2>Messages</h2><p class="client-desk-footnote">Messages are kept with the project they relate to.</p></div></div>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderMessages(project) + '</article>'; }).join('') || '<p class="client-desk-empty">Project messages will appear here when available.</p>';
    else if (currentPortalPage === 'billing' && !owner && !freelancer) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Payment clarity</p><h2>Invoices &amp; Payments</h2><p class="client-desk-footnote">Review approved quotes, payment dates, and invoice status.</p></div></div>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderQuotes(project) + renderInvoices(project) + '</article>'; }).join('') || '<p class="client-desk-empty">Quotes and invoices will appear here.</p>';
    else if (currentPortalPage === 'profile' && !student) pageContent = renderProfileEditor() + renderStaffAgreementHistory() + renderDashboardCustomization() + roleGuidance + clientTools;
    var content = '<div id="clientDeskHome" class="client-desk-workspace"><div class="client-desk-main">' + pageContent + '</div></div>';
    renderShell(content, activeProfile);
    loadPortalAvatars();
    if (currentPortalPage === 'calendar') {
      updateCalendarTaskAssignees(portalRoot.querySelector('form[data-action="calendar-create-task"]'));
    }
    if (currentPortalPage === 'profile') {
      loadProfilePhoto(
        activeProfile.profile_photo_path,
        portalRoot.querySelector('[data-profile-photo]'),
        portalRoot.querySelector('[data-profile-photo-initials]')
      );
    }
    if (student && currentPortalPage === 'course') applyStudentCourseFilters();
    applyDashboardPreferences();
    openProjectIds.forEach(function (projectId) {
      var details = Array.prototype.find.call(portalRoot.querySelectorAll('details[data-project-details]'), function (element) {
        return element.dataset.projectId === projectId;
      });
      if (details) details.open = true;
    });
    openUiStates.forEach(function (state) {
      var details = Array.prototype.find.call(portalRoot.querySelectorAll('details[data-ui-state]'), function (element) {
        return element.dataset.uiState === state;
      });
      if (details) details.open = true;
    });
    if (pendingProjectOpen) {
      var selectedProject = portalRoot.querySelector('[data-project-id="' + pendingProjectOpen + '"]');
      if (selectedProject) {
        selectedProject.open = true;
        var projectContainer = selectedProject.parentElement.closest('details');
        while (projectContainer) {
          projectContainer.open = true;
          projectContainer = projectContainer.parentElement.closest('details');
        }
        if (pendingProjectSection) {
          var selectedSection = selectedProject.querySelector('[data-ui-state="project-' + pendingProjectOpen + '-' + pendingProjectSection + '"]');
          if (selectedSection) {
            selectedSection.open = true;
            var parentDetails = selectedSection.parentElement.closest('details');
            while (parentDetails) {
              parentDetails.open = true;
              parentDetails = parentDetails.parentElement.closest('details');
            }
          }
        }
        if (pendingProjectStep) {
          var selectedStep = selectedProject.querySelector('[data-step-id="' + pendingProjectStep + '"]');
          if (selectedStep) selectedStep.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else selectedProject.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      pendingProjectOpen = '';
      pendingProjectSection = '';
      pendingProjectStep = '';
    }
    if (pendingTeamMessageOpen) {
      var selectedMessage = portalRoot.querySelector('#teamMessage-' + CSS.escape(pendingTeamMessageOpen));
      if (selectedMessage) selectedMessage.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pendingTeamMessageOpen = '';
    }
    if (currentPortalPage === 'communication') {
      var messageList = portalRoot.querySelector('.client-desk-team-message-list');
      if (messageList) messageList.scrollTop = messageList.scrollHeight;
    }
    portalRoot.querySelectorAll('.client-desk-project-chat').forEach(function (messageList) {
      messageList.scrollTop = messageList.scrollHeight;
    });
  }

  async function submitRequest(form) {
    if (activeProfile.role !== 'customer') throw new Error('Client access is required to submit a service quote request.');
    var selectedServices = serviceCart.map(function (id) {
      return serviceCatalog.find(function (service) { return service.id === id; });
    }).filter(Boolean);
    if (!selectedServices.length) throw new Error('Add at least one service to your cart before requesting a quote.');
    var data = new FormData(form);
    var notes = String(data.get('description') || '').trim();
    var requestedServices = selectedServices.map(function (service) {
      return '- ' + service.title + ' (' + service.price + ')';
    });
    var description = 'Requested services:\n' + requestedServices.join('\n')
      + (notes ? '\n\nAdditional details:\n' + notes : '');
    if (description.length > 5000) throw new Error('Shorten the additional details and try again.');
    var result = await client.rpc('submit_project', {
      p_title: String(data.get('title')).trim(),
      p_service_category: String(data.get('service')),
      p_description: description,
      p_preferred_date: data.get('preferred_date') || null
    });
    if (result.error) throw result.error;
    serviceCart = [];
    await loadWorkspace();
    setStatus('Your quote request has been sent. FixerCtrl will confirm the scope, deposit, and next steps in the portal.', false);
  }

  async function submitMessage(form) {
    var data = new FormData(form);
    var body = String(data.get('body') || '').trim();
    var file = data.get('attachment');
    var hasFile = Boolean(file && file.size);
    var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    if (!body && !hasFile) throw new Error('Write a message or attach a file before sending.');
    if (body.length > 5000) throw new Error('Keep messages under 5,000 characters.');
    if (hasFile) {
      if (!extensions[file.type]) throw new Error('Choose a JPG, PNG, WebP, or PDF attachment.');
      if (file.size > 10485760) throw new Error('Choose an attachment no larger than 10 MB.');
    }
    var isInternal = activeProfile.role === 'owner' && form.querySelector('[name="internal"]') ? form.querySelector('[name="internal"]').checked : false;
    var result = await client.from('project_messages').insert({
      project_id: form.dataset.project,
      body: body || '(Attachment)',
      is_internal: isInternal
    }).select('id').single();
    if (result.error) throw result.error;
    if (hasFile) {
      var path = form.dataset.project + '/' + result.data.id + '/' + crypto.randomUUID() + '.' + extensions[file.type];
      var uploaded = await client.storage.from('client-project-files').upload(path, file, { contentType: file.type, upsert: false });
      if (uploaded.error) {
        await loadWorkspace();
        setStatus('Your message was sent, but its attachment could not be uploaded: ' + uploaded.error.message, true);
        return;
      }
      var attachment = await client.from('project_files').insert({
        project_id: form.dataset.project,
        message_id: result.data.id,
        uploaded_by: activeProfile.id,
        storage_path: path,
        file_name: file.name.slice(0, 255),
        content_type: file.type,
        size_bytes: file.size,
        is_internal: isInternal
      });
      if (attachment.error) {
        var cleanup = await client.storage.from('client-project-files').remove([path]);
        await loadWorkspace();
        setStatus('Your message was sent, but its attachment could not be shared.' + (cleanup.error ? ' The temporary upload could not be removed; contact support.' : ''), true);
        return;
      }
    }
    await loadWorkspace();
    setStatus('Your message has been sent.', false);
  }

  async function submitChecklistItem(form) {
    var data = new FormData(form);
    var result = await client.from('project_checklist').insert({
      project_id: form.dataset.project,
      title: String(data.get('title')).trim(),
      owner_kind: String(data.get('owner_kind')),
      is_internal: Boolean(data.get('internal')),
      due_at: data.get('due_at') ? new Date(String(data.get('due_at')) + 'T23:59:00').toISOString() : null
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('The checklist has been updated.', false);
  }

  async function submitPaymentSettings(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var eftInstructions = String(data.get('eft_instructions') || '').trim();
    for (var index = 0; index < relatedData.providers.length; index++) {
      var provider = relatedData.providers[index];
      var enabled = data.has('provider_' + provider.provider);
      if (provider.provider === 'eft' && enabled && !eftInstructions) throw new Error('Enter bank transfer instructions before enabling this payment option.');
      var update = await client.from('payment_providers').update({
        is_enabled: enabled,
        public_instructions: provider.provider === 'eft' ? eftInstructions : provider.public_instructions
      }).eq('provider', provider.provider);
      if (update.error) throw update.error;
    }
    await loadWorkspace();
    setStatus('Payment settings saved.', false);
  }

  async function submitPortalMemberships(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var result = await client.rpc('owner_set_portal_memberships', {
      p_user_id: data.get('user_id'),
      p_portal_roles: data.getAll('portal_role').map(function (role) { return String(role); })
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('Approved portal roles saved.', false);
  }

  function staffAgreementFormData(form) {
    var formData = new FormData(form);
    var value = function (key) { return String(formData.get(key) || '').trim(); };
    return {
      engagement_type: value('engagement_type'),
      worker_legal_name: value('worker_legal_name'),
      job_title: value('job_title'),
      employer_legal_name: value('employer_legal_name'),
      employer_registration_number: value('employer_registration_number'),
      employer_address: value('employer_address'),
      effective_date: value('effective_date'),
      work_location: value('work_location'),
      remuneration_terms: value('remuneration_terms'),
      pay_frequency: value('pay_frequency'),
      working_hours: value('working_hours'),
      notice_period: value('notice_period'),
      non_solicitation_period: value('non_solicitation_period'),
      counsel_reviewed: formData.has('counsel_reviewed'),
      employer_signature_name: value('employer_signature_name'),
      employer_authority_confirmed: formData.has('employer_authority_confirmed'),
      confirm_replacement: formData.has('confirm_replacement')
    };
  }

  function previewStaffAgreement(form) {
    if (activeProfile.role !== 'owner' || !form) throw new Error('Management access is required.');
    var agreementText = buildStaffAgreementText(staffAgreementFormData(form));
    var preview = form.querySelector('[data-agreement-preview]');
    var container = form.querySelector('[data-agreement-preview-container]');
    if (!preview || !container) throw new Error('The agreement preview could not be displayed.');
    preview.textContent = agreementText;
    form.dataset.previewText = agreementText;
    container.open = true;
    setStatus('Preview generated. Review the full text and obtain legal approval for this exact version before issuing.', false, form);
  }

  async function submitStaffAgreement(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var profile = (relatedData.profiles || []).find(function (entry) { return entry.id === form.dataset.profile; });
    if (!profile || !profile.portal_access || portalMembershipRoles(profile.id).indexOf('freelancer') === -1) {
      throw new Error('The account must have enabled, approved Staff access before an agreement can be issued.');
    }
    var data = staffAgreementFormData(form);
    if (data.effective_date && !calendarDateFromKey(data.effective_date)) throw new Error('Choose a valid agreement effective date.');
    if (!data.counsel_reviewed) throw new Error('South African legal counsel must review this agreement before issue.');
    if (!data.employer_authority_confirmed) throw new Error('Confirm your authority to sign for the employer.');
    if (currentStaffAgreement(profile.id) && !data.confirm_replacement) {
      throw new Error('Confirm that the current agreement will be replaced and Staff access paused.');
    }
    var agreementText = buildStaffAgreementText(data);
    if (form.dataset.previewText !== agreementText) {
      throw new Error('Generate and review a fresh agreement preview after the last edit before issuing.');
    }
    if (agreementText.length < 3000 || agreementText.length > 50000) {
      throw new Error('The generated agreement is incomplete or too long. Review the required fields.');
    }
    var result = await client.rpc('owner_issue_staff_agreement', {
      p_profile_id: profile.id,
      p_agreement_data: data,
      p_agreement_text: agreementText
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('Agreement issued and signed for the Employer. Staff access remains blocked until the staff member signs.', false);
  }

  async function signStaffAgreement(form) {
    if (activeProfile.role !== 'freelancer' || !activeProfile.staffAgreementPending) {
      throw new Error('There is no Staff agreement awaiting your signature.');
    }
    var formData = new FormData(form);
    var result = await client.rpc('sign_my_staff_agreement', {
      p_agreement_id: form.dataset.agreement,
      p_signature_name: String(formData.get('signature_name') || '').trim(),
      p_accept: formData.has('accept')
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    subscribeProgressUpdates();
    setStatus('Agreement signed. Your Staff workspace is now available.', false);
  }

  async function switchPortal(role) {
    if (!activeProfile || !activeProfile.portal_access || !['customer', 'freelancer', 'student'].includes(role)) {
      throw new Error('This portal is not available for your account.');
    }
    if (portalMembershipRoles(activeProfile.id).indexOf(role) === -1) {
      throw new Error('This portal has not been approved for your account.');
    }
    var result = await client.rpc('switch_my_portal_role', { p_portal_role: role });
    if (result.error) throw result.error;

    currentPortalPage = 'dashboard';
    var url = new URL(window.location.href);
    url.searchParams.set('portalPage', 'dashboard');
    window.history.replaceState(
      Object.assign({}, window.history.state || {}, { clientDeskPage: 'dashboard' }),
      '',
      url.pathname + url.search + url.hash
    );
    if (activeProfile.role === 'student' && role !== 'student') stopProtocolExplorer();
    await loadWorkspace();
    setStatus('Switched to the ' + portalRoleName(role) + '.', false);
  }

  async function submitPortalAccess(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var enabled = String(data.get('enabled'));
    if (enabled !== 'true' && enabled !== 'false') throw new Error('Choose a valid portal access setting.');
    var result = await client.rpc('owner_set_portal_access', {
      p_user_id: data.get('user_id'),
      p_enabled: enabled === 'true'
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus(enabled === 'true' ? 'Portal access granted.' : 'Portal access revoked.', false);
  }

  async function submitProfile(form) {
    if (!activeProfile || !activeProfile.portal_access) throw new Error('Active portal access is required.');
    var data = new FormData(form);
    var displayName = String(data.get('display_name') || '').trim();
    var bio = String(data.get('bio') || '').trim();
    if (!displayName || displayName.length > 100) throw new Error('Enter a name between 1 and 100 characters.');
    if (bio.length > 500) throw new Error('Your bio must be 500 characters or fewer.');

    var photo = data.get('photo');
    var hasPhoto = photo instanceof File && photo.size > 0;
    var oldPhotoPath = activeProfile.profile_photo_path || null;
    var newPhotoPath = oldPhotoPath;
    var uploadedPath = '';
    if (hasPhoto) {
      var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
      if (!extensions[photo.type]) throw new Error('Choose a JPEG, PNG, or WebP image.');
      if (photo.size > 5 * 1024 * 1024) throw new Error('Choose an image that is 5 MB or smaller.');
      if (!window.crypto || typeof window.crypto.randomUUID !== 'function') throw new Error('Secure photo uploads are unavailable in this browser.');
      uploadedPath = activeProfile.id + '/' + window.crypto.randomUUID() + '.' + extensions[photo.type];
      var uploaded = await client.storage.from('client-profile-photos').upload(uploadedPath, photo, {
        cacheControl: '3600',
        contentType: photo.type,
        upsert: false
      });
      if (uploaded.error) throw uploaded.error;
      newPhotoPath = uploadedPath;
    }

    try {
      var update = await client.from('client_profiles').update({
        display_name: displayName,
        bio: bio,
        profile_photo_path: newPhotoPath
      }).eq('id', activeProfile.id).select('id').single();
      if (update.error) throw update.error;
    } catch (error) {
      if (uploadedPath) {
        var rollback = await client.storage.from('client-profile-photos').remove([uploadedPath]);
        if (rollback.error) console.error('The unused profile photo could not be removed.', rollback.error);
      }
      throw error;
    }

    var photoCleanupError = null;
    if (uploadedPath && oldPhotoPath) {
      var removed = await client.storage.from('client-profile-photos').remove([oldPhotoPath]);
      if (removed.error) photoCleanupError = removed.error;
    }
    var preview = form.querySelector('[data-profile-photo]');
    var previewUrl = preview && preview.dataset.previewUrl;
    await loadWorkspace();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setStatus(photoCleanupError
      ? 'Profile saved, but the previous photo could not be removed.'
      : 'Profile saved.', Boolean(photoCleanupError));
  }

  async function submitProjectTeam(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var result = await client.rpc('owner_set_project_team', {
      p_project_id: form.dataset.project,
      p_freelancer_ids: new FormData(form).getAll('freelancer')
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('Project team saved.', false);
  }

  async function submitPaymentDispute(form) {
    if (activeProfile.role !== 'freelancer') throw new Error('Staff access is required to submit a payment query.');
    var data = new FormData(form);
    var periodStart = String(data.get('period_start') || '');
    var periodEnd = String(data.get('period_end') || '');
    if (!periodStart || !periodEnd || periodEnd < periodStart) throw new Error('Enter a valid payment period.');
    var amount = String(data.get('amount') || '').trim();
    var amountMinor = amount ? Math.round(Number(amount) * 100) : null;
    if (amount && (!Number.isSafeInteger(amountMinor) || amountMinor < 1)) throw new Error('Enter a valid amount or leave it blank.');
    var result = await client.from('staff_payment_disputes').insert({
      employee_id: activeProfile.id,
      payment_reference: String(data.get('payment_reference') || '').trim() || null,
      period_start: periodStart,
      period_end: periodEnd,
      amount_claimed_minor: amountMinor,
      currency: 'ZAR',
      issue_details: String(data.get('issue_details') || '').trim()
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('Your payment query has been recorded for management review.', false);
  }

  async function reviewPaymentDispute(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var result = await client.rpc('owner_review_staff_payment_dispute', {
      p_dispute_id: form.dataset.dispute,
      p_status: String(data.get('status')),
      p_resolution_note: String(data.get('resolution_note') || '').trim()
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('The payment query review has been saved and logged.', false);
  }

  async function submitTeamMessage(form) {
    if (activeProfile.role !== 'owner' && activeProfile.role !== 'freelancer') {
      throw new Error('Staff access is required to send a team message.');
    }
    var data = new FormData(form);
    var body = String(data.get('body') || '').trim();
    var file = data.get('attachment');
    var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    if (!body && (!file || !file.size)) throw new Error('Write a message or attach a file before sending.');
    if (file && file.size) {
      if (!extensions[file.type]) throw new Error('Choose a JPG, PNG, WebP, or PDF attachment.');
      if (file.size > 10485760) throw new Error('Choose an attachment no larger than 10 MB.');
    }
    var messageId = crypto.randomUUID();
    var path = '';
    var result = await client.from('team_messages').insert({
      id: messageId,
      author_id: activeProfile.id,
      recipient_id: form.dataset.recipient || null,
      mentioned_user_ids: form.dataset.recipient ? [] : data.getAll('mentioned_user_ids'),
      body: body || '(Attachment)'
    });
    if (result.error) throw result.error;
    if (file && file.size) {
      path = activeProfile.id + '/' + messageId + '/' + crypto.randomUUID() + '.' + extensions[file.type];
      var uploaded = await client.storage.from('team-message-attachments').upload(path, file, { contentType: file.type, upsert: false });
      if (uploaded.error) {
        await loadWorkspace();
        setStatus('Your message was sent, but the attachment could not be uploaded: ' + uploaded.error.message, true);
        return;
      }
    }
    if (path) {
      var attachment = await client.from('team_message_attachments').insert({
        message_id: messageId,
        uploaded_by: activeProfile.id,
        storage_path: path,
        file_name: file.name.slice(0, 255),
        content_type: file.type,
        size_bytes: file.size
      });
      if (attachment.error) {
        var cleanup = await client.storage.from('team-message-attachments').remove([path]);
        await loadWorkspace();
        setStatus('Your message was sent, but the attachment could not be shared.' + (cleanup.error ? ' The temporary upload also could not be removed; contact support.' : ''), true);
        return;
      }
    }
    await loadWorkspace();
    setStatus(form.dataset.recipient ? 'Your private message has been sent.' : 'Your update has been shared with the team.', false);
  }

  async function submitAutomaticAssignment(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var enabled = new FormData(form).has('enabled');
    var result = await client.rpc('owner_set_automatic_assignment', { p_enabled: enabled });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus(enabled ? 'The 24-hour fair assignment fallback is enabled.' : 'Automatic assignment is disabled. New work will remain under manual control.', false);
  }

  async function submitAnnouncement(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var title = String(data.get('title') || '').trim();
    var body = String(data.get('body') || '').trim();
    var linkLabel = String(data.get('link_label') || '').trim();
    var href = String(data.get('href') || '').trim();
    var audience = String(data.get('audience') || '');
    var publishedAt = new Date(String(data.get('published_at') || ''));
    var expiresInput = String(data.get('expires_at') || '');
    var expiresAt = expiresInput ? new Date(expiresInput) : null;
    if (title.length < 2 || title.length > 120 || body.length < 1 || body.length > 500 || linkLabel.length < 2 || linkLabel.length > 60) {
      throw new Error('Check the announcement title, message, and link label lengths.');
    }
    if (Number.isNaN(publishedAt.getTime()) || (expiresAt && Number.isNaN(expiresAt.getTime()))) {
      throw new Error('Choose valid publication and expiration dates.');
    }
    if (expiresAt && expiresAt <= publishedAt) throw new Error('The expiration time must be later than the publication time.');
    if (['public', 'portal', 'both'].indexOf(audience) === -1) throw new Error('Choose where this announcement should appear.');
    var internalHref = href.indexOf('#/') === 0;
    if (!internalHref) {
      var destination;
      try { destination = new URL(href); } catch (_error) { throw new Error('Use a site route such as #/podcast or a valid HTTPS link.'); }
      if (destination.protocol !== 'https:' || destination.username || destination.password) {
        throw new Error('External announcement links must use HTTPS and cannot include login details.');
      }
      href = destination.href;
    }
    var announcementId = String(data.get('id') || '');
    var payload = {
      title: title,
      body: body,
      link_label: linkLabel,
      href: href,
      audience: audience,
      published_at: publishedAt.toISOString(),
      expires_at: expiresAt ? expiresAt.toISOString() : null,
      is_published: data.has('is_published'),
      updated_by: activeProfile.id,
      updated_at: new Date().toISOString()
    };
    var result;
    if (announcementId) {
      result = await client.from('site_announcements').update(payload).eq('id', announcementId);
    } else {
      payload.created_by = activeProfile.id;
      result = await client.from('site_announcements').insert(payload);
    }
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus(!payload.is_published ? 'Announcement saved as a draft.' : publishedAt > new Date() ? 'Announcement scheduled.' : 'Announcement published.', false);
  }

  async function submitFile(form) {
    var data = new FormData(form);
    var file = data.get('file');
    var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    if (!file || !file.size) throw new Error('Select a document to upload.');
    if (!extensions[file.type]) throw new Error('Choose a JPG, PNG, WebP, or PDF document.');
    if (file.size > 10485760) throw new Error('Choose a document no larger than 10 MB.');
    var path = form.dataset.project + '/' + crypto.randomUUID() + '.' + extensions[file.type];
    var uploaded = await client.storage.from('client-project-files').upload(path, file, { contentType: file.type, upsert: false });
    if (uploaded.error) throw uploaded.error;
    var inserted = await client.from('project_files').insert({
      project_id: form.dataset.project,
      uploaded_by: activeProfile.id,
      storage_path: path,
      file_name: file.name.slice(0, 255),
      content_type: file.type,
      size_bytes: file.size,
      is_internal: activeProfile.role === 'owner' && Boolean(data.get('internal'))
    });
    if (inserted.error) {
      await client.storage.from('client-project-files').remove([path]);
      throw inserted.error;
    }
    await loadWorkspace();
    setStatus('The document has been uploaded to this project.', false);
  }

  async function submitStaffPrivateDocument(form) {
    if (activeProfile.role !== 'freelancer' || !activeProfile.portal_access
      || portalMembershipRoles(activeProfile.id).indexOf('freelancer') === -1) {
      throw new Error('Active Staff portal access is required to upload a private document.');
    }
    var data = new FormData(form);
    var file = data.get('file');
    var category = String(data.get('category') || '');
    var extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    if (!file || !file.size) throw new Error('Select a document to upload.');
    if (!extensions[file.type]) throw new Error('Choose a JPG, PNG, WebP, or PDF document.');
    if (file.size > 10485760) throw new Error('Choose a document no larger than 10 MB.');
    if (['bank_account_proof', 'identity_document', 'tax_document', 'other'].indexOf(category) === -1) {
      throw new Error('Choose a valid Staff document type.');
    }
    var path = activeProfile.id + '/' + crypto.randomUUID() + '.' + extensions[file.type];
    var storage = client.storage.from('staff-private-documents');
    var uploaded = await storage.upload(path, file, { contentType: file.type, upsert: false });
    if (uploaded.error) throw uploaded.error;
    var inserted = await client.from('client_staff_documents').insert({
      profile_id: activeProfile.id,
      uploaded_by: activeProfile.id,
      category: category,
      storage_path: path,
      file_name: String(file.name || 'Staff document').split(/[\\/]/).pop().slice(0, 255),
      content_type: file.type,
      size_bytes: file.size
    });
    if (inserted.error) {
      var cleanup = await storage.remove([path]);
      if (cleanup.error) throw new Error(inserted.error.message + ' The temporary upload could not be removed; contact support.');
      throw inserted.error;
    }
    await loadWorkspace();
    setStatus('Your private Staff document has been uploaded.', false);
  }

  async function submitQuote(form) {
    var data = new FormData(form);
    var cents = Math.round(Number(data.get('total')) * 100);
    if (!Number.isSafeInteger(cents) || cents < 1) throw new Error('Enter a valid quote total.');
    var descriptions = data.getAll('milestone_description');
    var amounts = data.getAll('milestone_amount');
    var dueDates = data.getAll('milestone_due');
    var sendTimes = data.getAll('milestone_send');
    var schedule = descriptions.map(function (description, index) {
      var amountMinor = Math.round(Number(amounts[index]) * 100);
      if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) throw new Error('Enter a valid amount for each payment milestone.');
      if (!dueDates[index] || !sendTimes[index]) throw new Error('Select a due date and invoice email time for every payment milestone.');
      return {
        description: String(description).trim(),
        amount_minor: String(amountMinor),
        due_at: new Date(String(dueDates[index]) + 'T12:00:00').toISOString(),
        email_send_at: new Date(String(sendTimes[index])).toISOString()
      };
    });
    var sum = schedule.reduce(function (total, item) { return total + Number(item.amount_minor); }, 0);
    if (sum !== cents) throw new Error('Payment milestone amounts must equal the quote total.');
    var quoteResult = await client.rpc('owner_create_project_quote', {
      p_project_id: form.dataset.project,
      p_scope: String(data.get('scope')).trim(),
      p_deliverables: String(data.get('deliverables')).trim(),
      p_exclusions: String(data.get('exclusions') || '').trim(),
      p_total_minor: cents,
      p_valid_until: data.get('valid_until'),
      p_schedule: schedule
    });
    if (quoteResult.error) throw quoteResult.error;
    await loadWorkspace();
    setStatus('Quote sent for client approval. The agreed invoice schedule will activate after approval.', false);
  }

  async function handleAction(event) {
    var target = event.target.closest('[data-action]');
    if (!target || !client) return;
    var action = target.dataset.action;
    try {
      if (action === 'preview-staff-agreement') {
        previewStaffAgreement(target.closest('form[data-action="issue-staff-agreement"]'));
      } else if (action === 'course-domain') {
        if (activeProfile.role !== 'student') throw new Error('Student access is required.');
        var selectedDomain = target.dataset.courseDomain;
        if (selectedDomain !== 'all' && !networkDomains().some(function (domain) { return domain[0] === selectedDomain; })) {
          throw new Error('This exam domain is unavailable.');
        }
        studentCourseState.courseDomain = selectedDomain;
        portalRoot.querySelectorAll('[data-action="course-domain"]').forEach(function (button) {
          var selected = button.dataset.courseDomain === selectedDomain;
          button.classList.toggle('is-active', selected);
          button.setAttribute('aria-pressed', String(selected));
        });
        applyStudentCourseFilters();
      } else if (action === 'toggle-chapter') {
        if (activeProfile.role !== 'student') throw new Error('Student access is required.');
        var chapterId = target.dataset.chapterId;
        if (!networkCurriculum().some(function (chapter) { return chapter[0] === chapterId; })) {
          throw new Error('This study chapter is unavailable.');
        }
        studentCourseState.selectedCourseChapter = chapterId;
        var completedChapters = studentCompletedChapters();
        var completedIndex = completedChapters.indexOf(chapterId);
        if (completedIndex === -1) completedChapters.push(chapterId);
        else completedChapters.splice(completedIndex, 1);
        saveStudentCompletedChapters(completedChapters);
        renderDashboard();
      } else if (['explorer-protocol', 'explorer-category', 'explorer-layer', 'explorer-step', 'explorer-event', 'explorer-mode', 'explorer-prev', 'explorer-next', 'explorer-play', 'explorer-reset'].indexOf(action) !== -1) {
        if (activeProfile.role !== 'student') throw new Error('Student access is required.');
        var explorerLesson = explorerLessonById(studentCourseState.explorerProtocol);
        if (action === 'explorer-protocol') {
          var selectedProtocol = protocolExplorerLessons().find(function (lesson) { return lesson.id === target.dataset.explorerProtocol; });
          if (!selectedProtocol) throw new Error('This protocol lesson is unavailable.');
          stopProtocolExplorer();
          studentCourseState.explorerProtocol = selectedProtocol.id;
          studentCourseState.explorerEvent = 0;
        } else if (action === 'explorer-category') {
          if (['all', 'core', 'application', 'security'].indexOf(target.dataset.explorerCategory) === -1) throw new Error('This protocol category is unavailable.');
          studentCourseState.explorerCategory = target.dataset.explorerCategory;
          var categoryMatch = explorerFilteredLessons();
          if (categoryMatch.length && !categoryMatch.some(function (lesson) { return lesson.id === studentCourseState.explorerProtocol; })) {
            studentCourseState.explorerProtocol = categoryMatch[0].id;
            studentCourseState.explorerEvent = 0;
            stopProtocolExplorer();
          }
        } else if (action === 'explorer-layer') {
          if (['all', '1', '2', '3', '4', '5', '6', '7'].indexOf(target.dataset.explorerLayer) === -1) throw new Error('This OSI layer is unavailable.');
          studentCourseState.explorerLayer = target.dataset.explorerLayer;
          var layerMatch = explorerFilteredLessons();
          if (layerMatch.length && !layerMatch.some(function (lesson) { return lesson.id === studentCourseState.explorerProtocol; })) {
            studentCourseState.explorerProtocol = layerMatch[0].id;
            studentCourseState.explorerEvent = 0;
            stopProtocolExplorer();
          }
        } else if (action === 'explorer-step') {
          var selectedStep = Number(target.dataset.explorerStep);
          if (!explorerLesson.steps[selectedStep]) throw new Error('This protocol step is unavailable.');
          stopProtocolExplorer();
          studentCourseState.explorerEvent = explorerLesson.events.findIndex(function (event) { return event.step === selectedStep; });
        } else if (action === 'explorer-event') {
          var selectedEvent = Number(target.dataset.explorerEvent);
          if (!explorerLesson.events[selectedEvent]) throw new Error('This packet event is unavailable.');
          stopProtocolExplorer();
          studentCourseState.explorerEvent = selectedEvent;
        } else if (action === 'explorer-mode') {
          if (['network', 'sequence'].indexOf(target.dataset.explorerMode) === -1) throw new Error('This visualization mode is unavailable.');
          studentCourseState.explorerMode = target.dataset.explorerMode;
        } else if (action === 'explorer-prev' || action === 'explorer-next') {
          stopProtocolExplorer();
          studentCourseState.explorerEvent = action === 'explorer-prev'
            ? Math.max(0, studentCourseState.explorerEvent - 1)
            : Math.min(explorerLesson.events.length - 1, studentCourseState.explorerEvent + 1);
        } else if (action === 'explorer-play') {
          if (studentCourseState.explorerPlaying) stopProtocolExplorer();
          else {
            if (studentCourseState.explorerEvent >= explorerLesson.events.length - 1) studentCourseState.explorerEvent = 0;
            startProtocolExplorer();
          }
        } else if (action === 'explorer-reset') {
          stopProtocolExplorer();
          studentCourseState.explorerEvent = 0;
        }
        renderDashboard();
      } else if (action === 'choose-account-type') {
        var roleSelect = portalRoot.querySelector('[name="portal_role"]');
        var accountType = target.dataset.accountType;
        if (roleSelect) roleSelect.value = accountType;
        portalRoot.querySelectorAll('[data-action="choose-account-type"]').forEach(function (button) {
          button.className = 'btn ' + (button.dataset.accountType === accountType ? '' : 'ghost');
          button.setAttribute('aria-pressed', button.dataset.accountType === accountType ? 'true' : 'false');
        });
      } else if (action === 'practice-quiz') {
        studentCourseState.quizSubmitted = false;
      } else if (action === 'calculate-subnet') {
        var address = portalRoot.querySelector('#ipv4Address');
        var prefix = portalRoot.querySelector('#cidrPrefix');
        var result = portalRoot.querySelector('[data-subnet-result]');
        if (!address || !prefix || !result) return;
        var validIpv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(address.value.trim());
        var cidr = Number(prefix.value);
        if (!validIpv4 || !Number.isInteger(cidr) || cidr < 1 || cidr > 32) {
          result.textContent = 'Enter a valid IPv4 address and whole-number prefix from 1 to 32.';
          return;
        }
        var octets = address.value.trim().split('.').map(Number);
        if (octets.some(function (octet) { return octet > 255; })) {
          result.textContent = 'Each IPv4 octet must be between 0 and 255.';
          return;
        }
        var mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
        var ip = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
        var network = (ip & mask) >>> 0;
        var broadcast = (network | (~mask >>> 0)) >>> 0;
        function octetString(value) { return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.'); }
        var bitString = octets.map(function (octet) { return octet.toString(2).padStart(8, '0'); }).join('');
        var bitMarkup = bitString.split('').map(function (bit, index) {
          return '<span class="' + (index < cidr ? 'is-network-bit' : 'is-host-bit') + '">' + bit + '</span>';
        }).join('');
        var firstHost = cidr >= 31 ? network : network + 1;
        var lastHost = cidr >= 31 ? broadcast : broadcast - 1;
        var usableHosts = cidr === 32 ? 1 : cidr === 31 ? 2 : Math.pow(2, 32 - cidr) - 2;
        var endAddressLabel = cidr === 31 ? 'Upper address' : cidr === 32 ? 'Range end' : 'Broadcast';
        var networkAddressLabel = cidr === 32 ? 'Route address' : 'Network';
        var subnetUse = cidr === 31 ? ' /31 point-to-point: both addresses are usable' : cidr === 32 ? ' /32 host route: one address' : '';
        result.innerHTML = '<p><strong>' + networkAddressLabel + ':</strong> ' + octetString(network) + '/' + cidr + ' &nbsp; <strong>' + endAddressLabel + ':</strong> ' + octetString(broadcast) + '</p><div class="client-desk-subnet-bits" role="img" aria-label="Address bits; first ' + cidr + ' bits are network bits, remaining bits are host bits">' + bitMarkup + '</div><p class="client-desk-footnote"><span class="client-desk-network-legend">Network bits</span> &nbsp; <span class="client-desk-host-legend">Host bits</span> &nbsp; <strong>Subnet mask:</strong> ' + octetString(mask) + '</p><p><strong>Address range:</strong> ' + octetString(firstHost) + ' – ' + octetString(lastHost) + ' &nbsp; <strong>Usable addresses:</strong> ' + usableHosts + escapeHtml(subnetUse) + '</p>';
      } else if (action === 'project-view') {
        if (activeProfile.role !== 'owner' || !['list', 'board'].includes(target.dataset.view)) {
          throw new Error('This project view is unavailable.');
        }
        projectPipelineView = target.dataset.view;
        projectPipelineState.page = 1;
        if (projectViewStorageKey) localStorage.setItem(projectViewStorageKey, projectPipelineView);
        refreshProjectPipelineResults();
        portalRoot.querySelectorAll('[data-action="project-view"]').forEach(function (button) {
          button.setAttribute('aria-pressed', String(button.dataset.view === projectPipelineView));
        });
        target.focus();
      } else if (action === 'project-page') {
        projectPipelineState.page = Number(target.dataset.page) || 1;
        refreshProjectPipelineResults();
      } else if (action === 'task-page') {
        taskQueueState.page = Number(target.dataset.page) || 1;
        refreshOwnerTaskQueueResults();
      } else if (action === 'team-page') {
        teamDirectoryState.page = Number(target.dataset.page) || 1;
        refreshTeamDirectoryResults();
      } else if (action === 'reset-project-filters') {
        projectPipelineState = { query: '', status: 'all', category: 'all', assignee: 'all', sort: 'attention', page: 1 };
        var projectSearch = portalRoot.querySelector('[data-portal-search]');
        if (projectSearch) projectSearch.value = '';
        renderDashboard();
      } else if (action === 'reset-task-filters') {
        taskQueueState = { query: '', status: 'open', assignee: 'all', due: 'all', sort: 'due', page: 1 };
        var taskSearch = portalRoot.querySelector('[data-portal-search]');
        if (taskSearch) taskSearch.value = '';
        renderDashboard();
      } else if (action === 'reset-team-filters') {
        teamDirectoryState = { query: '', role: 'all', page: 1 };
        var directorySearch = portalRoot.querySelector('[data-portal-search]');
        if (directorySearch) directorySearch.value = '';
        renderDashboard();
      } else if (action === 'edit-announcement') {
        if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
        var announcement = (relatedData.announcements || []).find(function (item) { return item.id === target.dataset.announcement; });
        var announcementForm = portalRoot.querySelector('form[data-action="announcement"]');
        if (!announcement || !announcementForm) throw new Error('This announcement is no longer available. Refresh and try again.');
        announcementForm.elements.namedItem('id').value = announcement.id;
        announcementForm.elements.namedItem('title').value = announcement.title;
        announcementForm.elements.namedItem('body').value = announcement.body;
        announcementForm.elements.namedItem('link_label').value = announcement.link_label;
        announcementForm.elements.namedItem('href').value = announcement.href;
        announcementForm.elements.namedItem('audience').value = announcement.audience;
        announcementForm.elements.namedItem('published_at').value = localDateTimeInput(announcement.published_at);
        announcementForm.elements.namedItem('expires_at').value = localDateTimeInput(announcement.expires_at);
        announcementForm.elements.namedItem('is_published').checked = announcement.is_published;
        var announcementEditor = announcementForm.closest('details');
        if (announcementEditor) announcementEditor.open = true;
        announcementForm.querySelector('[type="submit"]').textContent = 'Save changes';
        announcementForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        announcementForm.elements.namedItem('title').focus();
      } else if (action === 'clear-announcement-form') {
        var clearAnnouncementForm = target.closest('form[data-action="announcement"]');
        if (!clearAnnouncementForm || activeProfile.role !== 'owner') throw new Error('Management access is required.');
        clearAnnouncementForm.reset();
        clearAnnouncementForm.elements.namedItem('id').value = '';
        clearAnnouncementForm.elements.namedItem('published_at').value = localDateTimeInput();
        clearAnnouncementForm.querySelector('[type="submit"]').textContent = 'Save announcement';
        clearAnnouncementForm.elements.namedItem('title').focus();
      } else if (action === 'toggle-announcement') {
        if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
        var selectedAnnouncement = (relatedData.announcements || []).find(function (item) { return item.id === target.dataset.announcement; });
        if (!selectedAnnouncement) throw new Error('This announcement is no longer available. Refresh and try again.');
        target.disabled = true;
        var announcementUpdate = await client.from('site_announcements').update({
          is_published: !selectedAnnouncement.is_published,
          updated_by: activeProfile.id,
          updated_at: new Date().toISOString()
        }).eq('id', selectedAnnouncement.id);
        if (announcementUpdate.error) throw announcementUpdate.error;
        await loadWorkspace();
        setStatus(selectedAnnouncement.is_published ? 'Announcement paused.' : 'Announcement published or scheduled.', false);
      } else if (action === 'insert-mention') {
        var mentionForm = target.closest('form[data-action="team-message"]');
        var mentionSelect = mentionForm && mentionForm.querySelector('[data-mention-select]');
        var mention = mentionSelect && (relatedData.teamDirectory || []).find(function (entry) { return entry.id === mentionSelect.value; });
        if (!mentionForm || !mention) throw new Error('Select a teammate to mention.');
        var mentionTags = mentionForm.querySelector('[data-mention-tags]');
        if (mentionForm.querySelector('[data-mentioned-user-id="' + mention.id + '"]')) {
          setStatus('This teammate is already tagged in the message.', false, mentionForm);
        } else if (mentionForm.querySelectorAll('[data-mentioned-user-id]').length >= 20) {
          throw new Error('A message can tag up to 20 teammates.');
        } else {
          var messageInput = mentionForm.querySelector('[name="body"]');
          var taggedText = '@' + mention.display_name;
          messageInput.setRangeText(taggedText + ' ', messageInput.selectionStart, messageInput.selectionEnd, 'end');
          var hiddenMention = document.createElement('input');
          hiddenMention.type = 'hidden';
          hiddenMention.name = 'mentioned_user_ids';
          hiddenMention.value = mention.id;
          hiddenMention.dataset.mentionedUserId = mention.id;
          mentionForm.appendChild(hiddenMention);
          var tag = document.createElement('span');
          tag.className = 'client-desk-mention-tag';
          tag.dataset.mentionTag = mention.id;
          var tagLabel = document.createElement('span');
          tagLabel.textContent = '@' + mention.display_name;
          var removeTag = document.createElement('button');
          removeTag.type = 'button';
          removeTag.dataset.action = 'remove-mention';
          removeTag.dataset.mentionId = mention.id;
          removeTag.setAttribute('aria-label', 'Remove mention of ' + mention.display_name);
          removeTag.textContent = '×';
          tag.appendChild(tagLabel);
          tag.appendChild(removeTag);
          mentionTags.appendChild(tag);
          messageInput.focus();
        }
        mentionSelect.value = '';
      } else if (action === 'select-conversation') {
        selectedTeamConversation = target.dataset.conversation || 'group';
        teamChatMobileOpen = true;
        renderDashboard();
      } else if (action === 'chat-filter') {
        selectedTeamChatTab = target.dataset.filter || 'all';
        renderDashboard();
      } else if (action === 'new-chat') {
        selectedTeamChatTab = 'direct';
        renderDashboard();
        var chatSearch = portalRoot.querySelector('[data-team-chat-search]');
        if (chatSearch) chatSearch.focus();
      } else if (action === 'chat-back') {
        teamChatMobileOpen = false;
        renderDashboard();
      } else if (action === 'step-advance') {
        if (activeProfile.role !== 'freelancer') throw new Error('Only assigned staff can update this task.');
        var nextStatus = target.dataset.status;
        if (['in_progress', 'in_review'].indexOf(nextStatus) === -1) throw new Error('This task cannot be moved to that status.');
        target.disabled = true;
        var advance = await client.rpc('update_project_step', {
          p_step_id: target.dataset.step,
          p_status: nextStatus,
          p_feedback: null
        });
        if (advance.error) throw advance.error;
        await loadWorkspace();
        setStatus(nextStatus === 'in_review' ? 'Nice work. Sent for review.' : 'Task started. Your client tracker is up to date.', false);
      } else if (action === 'remove-mention') {
        var removeMentionForm = target.closest('form[data-action="team-message"]');
        var mentionId = target.dataset.mentionId;
        var hiddenMentionInput = removeMentionForm && removeMentionForm.querySelector('[data-mentioned-user-id="' + mentionId + '"]');
        var mentionTag = removeMentionForm && removeMentionForm.querySelector('[data-mention-tag="' + mentionId + '"]');
        if (hiddenMentionInput) hiddenMentionInput.remove();
        if (mentionTag) mentionTag.remove();
      } else if (action === 'calendar-day') {
        var selectedCalendarDate = calendarDateFromKey(target.dataset.date || '');
        if (!selectedCalendarDate || calendarDateKey(selectedCalendarDate) !== target.dataset.date) {
          throw new Error('This calendar date is unavailable.');
        }
        calendarSelectedDay = target.dataset.date;
        calendarMonth = new Date(selectedCalendarDate.getFullYear(), selectedCalendarDate.getMonth(), 1);
        renderDashboard();
      } else if (action === 'calendar-today') {
        var todayDate = new Date();
        calendarSelectedDay = calendarDateKey(todayDate);
        calendarMonth = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
        renderDashboard();
      } else if (action === 'calendar-prev' || action === 'calendar-next') {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + (action === 'calendar-prev' ? -1 : 1), 1);
        calendarSelectedDay = calendarDateKey(calendarMonth);
        renderDashboard();
      } else if (action === 'signout') {
        await client.auth.signOut();
        activeProfile = null;
        serviceCart = [];
        notificationStorageKey = '';
        renderSignIn();
      } else if (action === 'switch-portal') {
        await switchPortal(target.dataset.portalRole);
      } else if (action === 'notifications') {
        var panel = portalRoot.querySelector('[data-notification-panel]');
        var open = panel && panel.hidden;
        if (open) {
          var visibleNotifications = notificationEvents().filter(function (event) {
            return notificationState.archived.indexOf(notificationId(event)) === -1;
          }).slice(0, notificationState.showAll ? notificationEvents().length : 10);
          visibleNotifications.forEach(function (event) {
            var id = notificationId(event);
            if (notificationState.read.indexOf(id) === -1) notificationState.read.push(id);
          });
          await markTeamMentionsRead(visibleNotifications);
          saveNotificationState();
        }
        refreshNotificationPanel();
        panel = portalRoot.querySelector('[data-notification-panel]');
        if (panel) panel.hidden = !open;
        target.setAttribute('aria-expanded', open ? 'true' : 'false');
        var notificationWrap = target.closest('.client-desk-notification-wrap');
        if (notificationWrap) notificationWrap.classList.toggle('is-open', Boolean(open));
      } else if (action === 'close-notifications') {
        var notificationPanel = portalRoot.querySelector('[data-notification-panel]');
        var notificationButton = portalRoot.querySelector('[data-action="notifications"]');
        if (notificationPanel) notificationPanel.hidden = true;
        if (notificationButton) notificationButton.setAttribute('aria-expanded', 'false');
        var wrap = target.closest('.client-desk-notification-wrap');
        if (wrap) wrap.classList.remove('is-open');
      } else if (action === 'dismiss-notification') {
        var dismissedId = target.dataset.notification;
        if (notificationState.archived.indexOf(dismissedId) === -1) notificationState.archived.push(dismissedId);
        saveNotificationState();
        refreshNotificationPanel();
      } else if (action === 'archive-notifications') {
        var allNotifications = notificationEvents();
        await markTeamMentionsRead(allNotifications);
        allNotifications.forEach(function (event) {
          var id = notificationId(event);
          if (notificationState.archived.indexOf(id) === -1) notificationState.archived.push(id);
          if (notificationState.read.indexOf(id) === -1) notificationState.read.push(id);
        });
        notificationState.showAll = false;
        saveNotificationState();
        refreshNotificationPanel();
      } else if (action === 'view-earlier-notifications') {
        notificationState.showEarlier = true;
        refreshNotificationPanel();
        var earlierPanel = portalRoot.querySelector('[data-notification-panel]');
        if (earlierPanel) earlierPanel.hidden = false;
      } else if (action === 'view-notifications') {
        notificationState.showEarlier = false;
        notificationState.showAll = false;
        refreshNotificationPanel();
        var recentPanel = portalRoot.querySelector('[data-notification-panel]');
        if (recentPanel) recentPanel.hidden = false;
      } else if (action === 'view-all-notifications') {
        notificationState.showAll = true;
        var allVisibleNotifications = notificationEvents().filter(function (event) {
          return notificationState.archived.indexOf(notificationId(event)) === -1;
        });
        await markTeamMentionsRead(allVisibleNotifications);
        allVisibleNotifications.forEach(function (event) {
          var id = notificationId(event);
          if (notificationState.read.indexOf(id) === -1) notificationState.read.push(id);
        });
        saveNotificationState();
        refreshNotificationPanel();
        var allPanel = portalRoot.querySelector('[data-notification-panel]');
        if (allPanel) allPanel.hidden = false;
      } else if (action === 'dashboard-widget-move') {
        var definitions = dashboardWidgetDefinitions().map(function (widget) { return widget[0]; });
        var currentOrder = dashboardPreferences.order.filter(function (key) { return definitions.indexOf(key) !== -1; });
        definitions.forEach(function (key) { if (currentOrder.indexOf(key) === -1) currentOrder.push(key); });
        var widgetIndex = currentOrder.indexOf(target.dataset.widget);
        var destination = widgetIndex + (target.dataset.direction === 'up' ? -1 : 1);
        if (widgetIndex >= 0 && destination >= 0 && destination < currentOrder.length) {
          var movedWidget = currentOrder[widgetIndex];
          currentOrder[widgetIndex] = currentOrder[destination];
          currentOrder[destination] = movedWidget;
          dashboardPreferences.order = currentOrder;
          saveDashboardPreferences();
          applyDashboardPreferences();
          var customization = portalRoot.querySelector('.client-desk-dashboard-customize');
          var customizationOpen = customization && customization.open;
          if (customization) {
            customization.outerHTML = renderDashboardCustomization();
            portalRoot.querySelector('.client-desk-dashboard-customize').open = customizationOpen;
          }
        }
      } else if (action === 'dashboard-widget-reset') {
        dashboardPreferences = { order: [], hidden: [] };
        saveDashboardPreferences();
        applyDashboardPreferences();
        var resetDetails = target.closest('.client-desk-dashboard-customize');
        if (resetDetails) {
          resetDetails.outerHTML = renderDashboardCustomization();
          portalRoot.querySelector('.client-desk-dashboard-customize').open = true;
        }
      } else if (action === 'theme') {
        portalTheme = portalTheme === 'light' ? 'dark' : 'light';
        applyPortalTheme();
        window.dispatchEvent(new CustomEvent('fixerctrl:themechange', { detail: portalTheme }));
      } else if (action === 'step-review') {
        target.disabled = true;
        var feedbackField = portalRoot.querySelector('[data-review-feedback="' + target.dataset.step + '"]');
        var feedback = feedbackField ? feedbackField.value.trim() : '';
        var review = await client.rpc('update_project_step', {
          p_step_id: target.dataset.step,
          p_status: target.dataset.status,
          p_feedback: feedback || null
        });
        if (review.error) throw review.error;
        await loadWorkspace();
        setStatus(target.dataset.status === 'done' ? 'Deliverable approved. Project progress has been updated.' : 'Revision requested. Your feedback has been added to the project activity.', false);
      } else if (action === 'assign-step') {
        target.disabled = true;
        var stepRow = target.closest('.client-desk-step');
        var ownerField = stepRow && stepRow.querySelector('[data-step-owner]');
        var dueField = stepRow && stepRow.querySelector('[data-step-due]');
        if (!ownerField || !dueField) throw new Error('Assignment details are unavailable. Refresh the project and try again.');
        var assignment = await client.rpc('owner_assign_project_step', {
          p_step_id: target.dataset.step,
          p_owner_id: ownerField.value || null,
          p_due_at: dueField.value ? new Date(dueField.value + 'T23:59:00').toISOString() : null
        });
        if (assignment.error) throw assignment.error;
        await loadWorkspace();
        setStatus('The assignment and due date have been saved.', false);
      } else if (action === 'toggle-message-reaction') {
        var messageId = target.dataset.message;
        var emoji = target.dataset.emoji;
        if (!messageId || messageReactionEmojis.indexOf(emoji) === -1 || !(relatedData.messages || []).some(function (message) { return message.id === messageId; })) {
          throw new Error('This message reaction is unavailable. Refresh the project and try again.');
        }
        var existingReaction = (relatedData.messageReactions || []).some(function (reaction) {
          return reaction.message_id === messageId && reaction.user_id === activeProfile.id && reaction.emoji === emoji;
        });
        var reactionChange = existingReaction
          ? await client.from('project_message_reactions').delete().eq('message_id', messageId).eq('user_id', activeProfile.id).eq('emoji', emoji)
          : await client.from('project_message_reactions').insert({ message_id: messageId, user_id: activeProfile.id, emoji: emoji });
        if (reactionChange.error) throw reactionChange.error;
        if (existingReaction) {
          relatedData.messageReactions = (relatedData.messageReactions || []).filter(function (reaction) {
            return !(reaction.message_id === messageId && reaction.user_id === activeProfile.id && reaction.emoji === emoji);
          });
        } else {
          relatedData.messageReactions = relatedData.messageReactions || [];
          relatedData.messageReactions.push({ message_id: messageId, user_id: activeProfile.id, emoji: emoji });
        }
        var reactionsContainer = target.closest('[data-message-reactions]');
        if (reactionsContainer) {
          reactionsContainer.outerHTML = renderMessageReactions(messageId);
          var focusedReaction = Array.prototype.find.call(portalRoot.querySelectorAll('[data-action="toggle-message-reaction"]'), function (button) {
            return button.dataset.message === messageId && button.dataset.emoji === emoji;
          });
          if (focusedReaction) focusedReaction.focus();
        }
      } else if (action === 'toggle-service-cart') {
        if (activeProfile.role !== 'customer') throw new Error('Client access is required to choose services.');
        var serviceId = target.dataset.serviceId;
        if (!serviceCatalog.some(function (service) { return service.id === serviceId; })) throw new Error('That service is unavailable. Refresh the portal and try again.');
        var cartIndex = serviceCart.indexOf(serviceId);
        if (cartIndex === -1) serviceCart.push(serviceId);
        else serviceCart.splice(cartIndex, 1);
        var store = portalRoot.querySelector('[data-service-store]');
        if (store) {
          store.outerHTML = renderServiceStore();
          var updatedAction = Array.prototype.find.call(portalRoot.querySelectorAll('[data-action="toggle-service-cart"]'), function (button) {
            return button.dataset.serviceId === serviceId;
          });
          if (updatedAction) updatedAction.focus();
        } else {
          renderDashboard();
        }
      } else if (action === 'refresh') {
        target.disabled = true;
        await loadWorkspace();
        setStatus('Project information has been refreshed.', false);
      } else if (action === 'add-milestone') {
        var quoteForm = target.closest('form[data-action="quote"]');
        var milestoneList = quoteForm && quoteForm.querySelector('[data-milestone-list]');
        if (!milestoneList || milestoneList.querySelectorAll('[data-milestone-row]').length >= 12) throw new Error('A quote can have up to 12 payment milestones.');
        var row = document.createElement('div');
        row.className = 'client-desk-field-grid';
        row.setAttribute('data-milestone-row', '');
        row.innerHTML = '<div class="field"><label class="client-desk-label">Milestone name</label><input name="milestone_description" required maxlength="240" placeholder="e.g. Final handover"></div><div class="field"><label class="client-desk-label">Amount (ZAR)</label><input name="milestone_amount" type="number" min="0.01" step="0.01" required></div><div class="field"><label class="client-desk-label">Payment due</label><input name="milestone_due" type="date" required></div><div class="field"><label class="client-desk-label">Email invoice on</label><input name="milestone_send" type="datetime-local" required></div><button class="btn ghost" type="button" data-action="remove-milestone" aria-label="Remove payment milestone">Remove</button>';
        milestoneList.appendChild(row);
        row.querySelector('input').focus();
      } else if (action === 'remove-milestone') {
        var milestoneForm = target.closest('form[data-action="quote"]');
        var rows = milestoneForm && milestoneForm.querySelectorAll('[data-milestone-row]');
        if (rows && rows.length > 1) target.closest('[data-milestone-row]').remove();
      } else if (action === 'pay') {
        target.disabled = true;
        var checkout = await client.functions.invoke('create-payment', { body: { invoice_id: target.dataset.invoice, provider: target.dataset.provider } });
        if (checkout.error) throw checkout.error;
        if (checkout.data && checkout.data.manual) {
          setStatus('Manual payment reference: ' + checkout.data.reference + '. ' + checkout.data.instructions, false);
          target.disabled = false;
        } else if (checkout.data && checkout.data.form_url && checkout.data.form_fields) {
          var payFastAction = new URL(checkout.data.form_url);
          if (!['https://www.payfast.co.za', 'https://sandbox.payfast.co.za'].includes(payFastAction.origin) || payFastAction.pathname !== '/eng/process') throw new Error('The payment link could not be verified. Contact support before continuing.');
          var form = document.createElement('form');
          form.method = 'post';
          form.action = checkout.data.form_url;
          Object.keys(checkout.data.form_fields).forEach(function (name) {
            var input = document.createElement('input');
            input.type = 'hidden';
            input.name = name;
            input.value = checkout.data.form_fields[name];
            form.appendChild(input);
          });
          document.body.appendChild(form);
          form.submit();
        } else if (checkout.data && checkout.data.checkout_url && new URL(checkout.data.checkout_url).origin === 'https://checkout.stripe.com') {
          window.location.assign(checkout.data.checkout_url);
        } else throw new Error('The payment service did not provide a valid payment link. Contact support for assistance.');
      } else if (action === 'retry-invoice') {
        if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
        var retry = await client.rpc('owner_retry_invoice_email', { p_invoice_id: target.dataset.invoice });
        if (retry.error) throw retry.error;
        await loadWorkspace();
        setStatus('The invoice email has been scheduled for retry.', false);
      } else if (action === 'accept-quote') {
        target.disabled = true;
        var accepted = await client.rpc('accept_project_quote', { p_quote_id: target.dataset.quote });
        if (accepted.error) throw accepted.error;
        await loadWorkspace();
        setStatus('Quote approved. The agreed invoice schedule is now active.', false);
      } else if (action === 'checklist' && target.checked) {
        var taskUpdate = await client.rpc('complete_customer_checklist_item', { p_item_id: target.dataset.id });
        if (taskUpdate.error) throw taskUpdate.error;
        await loadWorkspace();
      } else if (action === 'save-project') {
        var projectToSave = projectCache.find(function (item) { return item.id === target.dataset.project; });
        if (!projectToSave) return;
        var saved = await client.from('projects').update({ status: projectToSave.status, next_action: projectToSave.next_action }).eq('id', projectToSave.id);
        if (saved.error) throw saved.error;
        await loadWorkspace();
        setStatus('The project update has been saved.', false);
      }
    } catch (error) {
      setStatus(error.message || 'This action could not be completed. Please retry.', true);
      target.disabled = false;
    }
  }

  async function handlePortalPageNavigation(event) {
    var link = event.target.closest('[data-portal-page]');
    if (!link || link.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    if (activeProfile && activeProfile.role === 'student' && ['dashboard', 'course'].indexOf(link.dataset.portalPage) === -1) {
      stopProtocolExplorer();
    }
    if (link.dataset.mentionId) {
      var markRead = await client.from('team_message_mentions').update({ read_at: new Date().toISOString() }).eq('id', link.dataset.mentionId);
      if (markRead.error) {
        setStatus('The mention could not be marked as read. Please retry.', true);
        return;
      }
      var selectedMention = (relatedData.teamMentions || []).find(function (mention) { return mention.id === link.dataset.mentionId; });
      if (selectedMention) selectedMention.read_at = new Date().toISOString();
    }
    currentPortalPage = link.dataset.portalPage;
    currentPortalSection = portalPageTitle(currentPortalPage);
    if (activeProfile.role === 'student' && currentPortalPage === 'course') {
      var requestedChapter = link.dataset.openCourseChapter || '';
      var requestedDomain = link.dataset.openCourseDomain || '';
      if (requestedChapter && networkCurriculum().some(function (chapter) { return chapter[0] === requestedChapter; })) {
        studentCourseState.selectedCourseChapter = requestedChapter;
        studentCourseState.courseQuery = '';
        studentCourseState.courseDomain = requestedChapter.split('-')[0];
      } else if (requestedDomain === 'all' || networkDomains().some(function (domain) { return domain[0] === requestedDomain; })) {
        studentCourseState.selectedCourseChapter = '';
        studentCourseState.courseQuery = '';
        studentCourseState.courseDomain = requestedDomain || 'all';
      }
    }
    if (link.dataset.projectStatus) {
      projectPipelineState = {
        query: '',
        status: statuses.some(function (status) { return status[0] === link.dataset.projectStatus; }) ? link.dataset.projectStatus : 'all',
        category: 'all',
        assignee: 'all',
        sort: 'attention',
        page: 1
      };
    }
    if (link.dataset.taskStatus || link.dataset.taskAssignee || link.dataset.taskDue) {
      taskQueueState = {
        query: '',
        status: link.dataset.taskStatus || 'open',
        assignee: link.dataset.taskAssignee || 'all',
        due: link.dataset.taskDue || 'all',
        sort: 'due',
        page: 1
      };
    }
    if (link.dataset.calendarDate && currentPortalPage === 'calendar') {
      var requestedCalendarDate = calendarDateFromKey(link.dataset.calendarDate);
      if (requestedCalendarDate) {
        calendarSelectedDay = link.dataset.calendarDate;
        calendarMonth = new Date(requestedCalendarDate.getFullYear(), requestedCalendarDate.getMonth(), 1);
        calendarQuery = '';
      }
    }
    pendingProjectOpen = link.dataset.openProject || '';
    pendingProjectSection = link.dataset.openSection || '';
    pendingProjectStep = link.dataset.openStep || '';
    if (pendingProjectOpen && currentPortalPage === 'projects') {
      if (activeProfile.role === 'owner' && projectPipelineView === 'board') projectPipelineView = 'list';
      projectPipelineState = { query: '', status: 'all', category: 'all', assignee: 'all', sort: 'attention', page: 1 };
      var targetProjectIndex = filteredPipelineProjects().findIndex(function (project) { return project.id === pendingProjectOpen; });
      if (targetProjectIndex >= 0) projectPipelineState.page = Math.floor(targetProjectIndex / portalListPageSize) + 1;
    }
    pendingTeamMessageOpen = link.dataset.openTeamMessage || '';
    teamChatMobileOpen = false;
    if (pendingTeamMessageOpen) {
      selectedTeamConversation = 'group';
      teamChatMobileOpen = true;
    }
    if (link.dataset.openConversation) {
      selectedTeamConversation = link.dataset.openConversation;
      teamChatMobileOpen = true;
      pendingTeamMessageDraft = link.dataset.teamDraft || '';
    }
    var nextState = Object.assign({}, window.history.state || {}, { clientDeskPage: currentPortalPage });
    var pageUrl = new URL(window.location.href);
    pageUrl.searchParams.set('portalPage', currentPortalPage);
    window.history.pushState(nextState, '', pageUrl.pathname + pageUrl.search + pageUrl.hash);
    renderDashboard();
    if (activeProfile.role === 'student' && currentPortalPage === 'course' && studentCourseState.selectedCourseChapter) {
      var courseTarget = portalRoot.querySelector('[data-course-chapter="' + studentCourseState.selectedCourseChapter + '"]');
      if (courseTarget) courseTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    portalRoot.querySelectorAll('.client-desk-mobile-menu[open]').forEach(function (menu) { menu.open = false; });
  }

  function handlePortalPagePopState(event) {
    if (!activeProfile) return;
    var requestedPage = event.state && event.state.clientDeskPage || new URLSearchParams(window.location.search).get('portalPage') || 'dashboard';
    currentPortalPage = portalPageAllowed(requestedPage, activeProfile.role) ? requestedPage : 'dashboard';
    currentPortalSection = portalPageTitle(currentPortalPage);
    renderDashboard();
  }

  function handlePortalNavigation(event) {
    var link = event.target.closest('[data-portal-nav]');
    if (!link || link.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    var targetName = link.dataset.target;
    var target = document.getElementById(targetName);
    if (targetName === 'clientDeskClients' && target) target = target.querySelector('details') || target;
    if (!target && ['messages', 'files', 'billing', 'finance', 'team', 'timeline', 'deliverables'].indexOf(targetName) !== -1) {
      target = portalRoot.querySelector('[data-portal-section="' + targetName + '"]');
    }
    if (!target) return;
    if (link.dataset.section) {
      var section = target.querySelector('[data-portal-section="' + link.dataset.section + '"]');
      if (section) target = section;
    }
    var project = target.closest('details[data-project-details]');
    var expandable = target.closest('details');
    while (expandable) {
      expandable.open = true;
      expandable = expandable.parentElement.closest('details');
    }
    if (project) project.open = true;
    var label = link.dataset.label || (link.querySelector('span') && link.querySelector('span').textContent.trim());
    currentPortalSection = targetName === 'clientDeskHome'
      ? activeProfile.role === 'owner' ? 'Overview' : 'Dashboard'
      : link.dataset.section === 'deliverables' ? 'Deliverables & Approvals'
        : link.dataset.section === 'billing' ? 'Invoices & Payments'
          : label || (targetName === 'clientDeskProjects' ? 'Projects' : 'Workspace');
    portalRoot.querySelectorAll('[data-portal-nav]').forEach(function (item) {
      if (item.dataset.target === link.dataset.target) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    portalRoot.querySelectorAll('.client-desk-nav-more[open]').forEach(function (menu) { menu.open = false; });
    portalRoot.querySelectorAll('.client-desk-mobile-menu[open]').forEach(function (menu) { menu.open = false; });
    var notificationPanel = portalRoot.querySelector('[data-notification-panel]');
    var notificationButton = portalRoot.querySelector('[data-action="notifications"]');
    if (notificationPanel) notificationPanel.hidden = true;
    if (notificationButton) notificationButton.setAttribute('aria-expanded', 'false');
    var notificationWrap = portalRoot.querySelector('.client-desk-notification-wrap');
    if (notificationWrap) notificationWrap.classList.remove('is-open');
    var backLink = portalRoot.querySelector('[data-back-dashboard]');
    if (backLink) backLink.hidden = targetName === 'clientDeskHome';
    var breadcrumb = portalRoot.querySelector('[data-current-section]');
    if (breadcrumb) breadcrumb.textContent = currentPortalSection;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handlePortalSearch(event) {
    var courseSearch = event.target.closest('[data-course-search]');
    if (courseSearch) {
      if (!activeProfile || activeProfile.role !== 'student') return;
      studentCourseState.courseQuery = courseSearch.value;
      applyStudentCourseFilters();
      return;
    }
    var resourceSearch = event.target.closest('[data-study-search]');
    if (resourceSearch) {
      if (!activeProfile || activeProfile.role !== 'student') return;
      applyStudyResourceSearch(resourceSearch.value);
      return;
    }
    var explorerSearch = event.target.closest('[data-explorer-search]');
    if (explorerSearch) {
      if (!activeProfile || activeProfile.role !== 'student') return;
      studentCourseState.explorerSearch = explorerSearch.value;
      var protocolList = portalRoot.querySelector('[data-explorer-protocol-list]');
      var protocolCount = portalRoot.querySelector('[data-explorer-count]');
      if (protocolList) protocolList.innerHTML = renderExplorerProtocolList();
      if (protocolCount) protocolCount.textContent = explorerFilteredLessons().length;
      return;
    }
    var chatSearchInput = event.target.closest('[data-team-chat-search]');
    if (chatSearchInput) {
      teamChatSearch = chatSearchInput.value;
      var query = teamChatSearch.trim().toLowerCase();
      var conversations = portalRoot.querySelectorAll('.client-desk-conversation');
      var visible = 0;
      conversations.forEach(function (item) {
        item.hidden = Boolean(query) && !item.textContent.toLowerCase().includes(query);
        if (!item.hidden) visible++;
      });
      var empty = portalRoot.querySelector('[data-team-chat-empty]');
      if (empty) empty.hidden = visible > 0;
      return;
    }
    var input = event.target.closest('[data-portal-search]');
    if (!input) return;
    var query = input.value.trim().toLowerCase();
    if (currentPortalPage === 'calendar') {
      calendarQuery = input.value;
      var calendarHost = portalRoot.querySelector('#clientDeskCalendarHost');
      if (calendarHost) calendarHost.innerHTML = renderCalendar();
      updateCalendarTaskAssignees(portalRoot.querySelector('form[data-action="calendar-create-task"]'));
      return;
    }
    if (currentPortalPage === 'projects') {
      projectPipelineState.query = input.value;
      projectPipelineState.page = 1;
      refreshProjectPipelineResults();
      return;
    }
    if (currentPortalPage === 'tasks' && activeProfile.role === 'owner') {
      taskQueueState.query = input.value;
      taskQueueState.page = 1;
      refreshOwnerTaskQueueResults();
      return;
    }
    if (currentPortalPage === 'team' && activeProfile.role === 'owner') {
      teamDirectoryState.query = input.value;
      teamDirectoryState.page = 1;
      refreshTeamDirectoryResults();
      return;
    }
    if (currentPortalPage === 'tasks') {
      var tasks = portalRoot.querySelectorAll('.client-desk-staff-task');
      var visibleTasks = 0;
      tasks.forEach(function (task) {
        task.hidden = Boolean(query) && !task.textContent.toLowerCase().includes(query);
        if (!task.hidden) visibleTasks++;
      });
      portalRoot.querySelectorAll('.client-desk-task-group').forEach(function (group) {
        group.hidden = !group.querySelector('.client-desk-staff-task:not([hidden])');
      });
      var taskEmpty = portalRoot.querySelector('[data-task-search-empty]');
      if (taskEmpty) taskEmpty.hidden = !query || visibleTasks > 0;
      return;
    }
    var projects = portalRoot.querySelectorAll('[data-project-details]');
    var visibleCount = 0;
    projects.forEach(function (project) {
      project.hidden = Boolean(query) && !project.textContent.toLowerCase().includes(query);
      if (!project.hidden) visibleCount++;
    });
    var empty = portalRoot.querySelector('[data-portal-search-empty]');
    if (empty) empty.hidden = !query || visibleCount > 0;
  }

  function handlePortalKeydown(event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      var search = portalRoot && (portalRoot.querySelector('[data-explorer-search]') || portalRoot.querySelector('[data-portal-search]'));
      if (search) search.focus();
    } else if (event.key === 'Escape' && portalRoot) {
      var panel = portalRoot.querySelector('[data-notification-panel]');
      var button = portalRoot.querySelector('[data-action="notifications"]');
      if (panel) panel.hidden = true;
      if (button) button.setAttribute('aria-expanded', 'false');
      var notificationWrap = portalRoot.querySelector('.client-desk-notification-wrap');
      if (notificationWrap) notificationWrap.classList.remove('is-open');
      portalRoot.querySelectorAll('.client-desk-user-menu').forEach(function (menu) { menu.open = false; });
      var mobileMenu = portalRoot.querySelector('.client-desk-mobile-menu[open]');
      if (mobileMenu) {
        mobileMenu.open = false;
        mobileMenu.querySelector('summary').focus();
      }
      portalRoot.querySelectorAll('.client-desk-reaction-picker[open]').forEach(function (picker) { picker.open = false; });
    }
  }

  function handleOutsideClick(event) {
    if (!portalRoot) return;
    if (!event.target.closest('.client-desk-notification-wrap')) {
      var panel = portalRoot.querySelector('[data-notification-panel]');
      var button = portalRoot.querySelector('[data-action="notifications"]');
      if (panel) panel.hidden = true;
      if (button) button.setAttribute('aria-expanded', 'false');
      var wrap = portalRoot.querySelector('.client-desk-notification-wrap');
      if (wrap) wrap.classList.remove('is-open');
    }
    portalRoot.querySelectorAll('.client-desk-reaction-picker[open]').forEach(function (picker) {
      if (!picker.contains(event.target)) picker.open = false;
    });
    portalRoot.querySelectorAll('.client-desk-user-menu[open], .client-desk-mobile-menu[open]').forEach(function (menu) {
      if (!menu.contains(event.target)) menu.open = false;
    });
  }

  async function submitCalendarTask(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var stage = (relatedData.stages || []).find(function (item) { return item.id === data.get('stage_id'); });
    var dueDate = String(data.get('due_date') || '');
    if (!stage) throw new Error('Choose a workflow stage for this task.');
    if (!calendarDateFromKey(dueDate)) throw new Error('Choose a valid task due date.');
    var result = await client.rpc('owner_create_project_step', {
      p_project_id: stage.project_id,
      p_stage_id: stage.id,
      p_title: String(data.get('title') || '').trim(),
      p_description: String(data.get('description') || '').trim(),
      p_owner_id: data.get('owner_id') || null,
      p_due_at: new Date(dueDate + 'T23:59:00').toISOString()
    });
    if (result.error) throw result.error;
    calendarSelectedDay = dueDate;
    var selectedDate = calendarDateFromKey(dueDate);
    calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    await loadWorkspace();
    setStatus('Internal task added to the project calendar.', false);
  }

  async function submitCalendarTaskAssignment(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var step = (relatedData.steps || []).find(function (item) { return item.id === form.dataset.step && item.is_internal; });
    var data = new FormData(form);
    var dueDate = String(data.get('due_date') || '');
    if (!step) throw new Error('This internal task is no longer available. Refresh and try again.');
    if (!calendarDateFromKey(dueDate)) throw new Error('Choose a valid task due date.');
    if (data.get('owner_id') === '__reassignment_required__') {
      throw new Error('Choose an active project team member or Unassigned before saving.');
    }
    var result = await client.rpc('owner_assign_project_step', {
      p_step_id: step.id,
      p_owner_id: data.get('owner_id') || null,
      p_due_at: new Date(dueDate + 'T23:59:00').toISOString()
    });
    if (result.error) throw result.error;
    calendarSelectedDay = dueDate;
    var selectedDate = calendarDateFromKey(dueDate);
    calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    await loadWorkspace();
    setStatus('Task assignment and due date saved.', false);
  }

  async function handleSubmit(event) {
    var form = event.target.closest('form[data-action]');
    if (!form) return;
    event.preventDefault();
    var action = form.dataset.action;
    var submit = form.querySelector('[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      if (action === 'signin') {
        var credentials = new FormData(form);
        var email = String(credentials.get('email')).trim();
        var password = String(credentials.get('password'));
        var response = await client.auth.signInWithPassword({ email: email, password: password });
        if (response.error) throw response.error;
      } else if (action === 'signup') {
        var signupData = new FormData(form);
        var signupResponse = await client.auth.signUp({
          email: String(signupData.get('email')).trim(),
          password: String(signupData.get('password')),
          options: {
            data: {
              full_name: String(signupData.get('name')).trim(),
              portal_role: String(signupData.get('portal_role') || 'customer')
            }
          }
        });
        if (signupResponse.error) throw signupResponse.error;
        if (signupResponse.data.session) {
          form.reset();
          var createdRole = String(signupData.get('portal_role') || 'customer');
          setStatus(createdRole === 'student'
            ? 'Student portal requested. An Admin must approve the role and enable access before you can enter.'
            : 'Client portal requested. An Admin must approve the role and enable access before you can enter.', false, form);
        } else {
          form.reset();
          setStatus('Account request received. Check your email to confirm your address, then sign in. An admin must approve portal access.', false, form);
        }
      } else if (action === 'practice-quiz') {
        if (activeProfile.role !== 'student') throw new Error('Student access is required.');
        var quizData = new FormData(form);
        studentCourseState.quizAnswers = {};
        for (var questionIndex = 0; questionIndex < networkPracticeQuestions().length; questionIndex++) {
          var answer = quizData.get('practice-' + questionIndex);
          if (answer !== null) studentCourseState.quizAnswers[questionIndex] = Number(answer);
        }
        studentCourseState.quizSubmitted = true;
        renderDashboard();
      } else if (action === 'request') await submitRequest(form);
      else if (action === 'message') await submitMessage(form);
      else if (action === 'upload') await submitFile(form);
      else if (action === 'staff-document') await submitStaffPrivateDocument(form);
      else if (action === 'calendar-create-task') await submitCalendarTask(form);
      else if (action === 'calendar-task-assignment') await submitCalendarTaskAssignment(form);
      else if (action === 'checklist-add') await submitChecklistItem(form);
      else if (action === 'payment-settings') await submitPaymentSettings(form);
      else if (action === 'portal-memberships') await submitPortalMemberships(form);
      else if (action === 'portal-access') await submitPortalAccess(form);
      else if (action === 'issue-staff-agreement') await submitStaffAgreement(form);
      else if (action === 'sign-staff-agreement') await signStaffAgreement(form);
      else if (action === 'profile') await submitProfile(form);
      else if (action === 'team') await submitProjectTeam(form);
      else if (action === 'team-message') await submitTeamMessage(form);
      else if (action === 'announcement') await submitAnnouncement(form);
      else if (action === 'payment-dispute') await submitPaymentDispute(form);
      else if (action === 'payment-dispute-review') await reviewPaymentDispute(form);
      else if (action === 'automatic-assignment') await submitAutomaticAssignment(form);
      else if (action === 'delete-profile') {
        var deletionCredentials = new FormData(form);
        if ((activeProfile.role !== 'customer' && activeProfile.role !== 'deleted') || !deletionCredentials.get('confirm')) {
          throw new Error('Confirm that you want to permanently delete this client account.');
        }
        var reauthenticated = await client.auth.signInWithPassword({
          email: activeProfile.email,
          password: String(deletionCredentials.get('password'))
        });
        if (reauthenticated.error) throw reauthenticated.error;
        var deletion = await client.functions.invoke('delete-client-profile');
        if (deletion.error) {
          await loadWorkspace();
          setStatus(deletion.error.message || 'Account deletion could not be completed. Retry or contact FixerCtrl.', true);
          return;
        }
        await client.auth.signOut({ scope: 'local' });
        activeProfile = null;
        serviceCart = [];
        renderSignIn();
        setStatus('Your client account has been removed. Project records remain anonymized.', false);
      }
      else if (action === 'manual-paid') {
        if (activeProfile.role !== 'owner' || !new FormData(form).get('verified')) throw new Error('Confirm that the bank transfer has been received before recording payment.');
        var reconciliation = await client.rpc('owner_mark_invoice_paid', { p_invoice_id: form.dataset.invoice });
        if (reconciliation.error) throw reconciliation.error;
        await loadWorkspace();
        setStatus('The bank transfer has been reconciled and recorded.', false);
      }
      else if (action === 'quote') await submitQuote(form);
    } catch (error) {
      setStatus(error.message || 'This request could not be completed.', true, form);
    } finally {
      if (submit && document.body.contains(submit)) submit.disabled = false;
    }
  }

  async function handleChange(event) {
    var paymentPeriodControl = event.target.closest('[data-payment-period-start], [data-payment-period-end]');
    if (paymentPeriodControl) {
      var paymentPeriodForm = paymentPeriodControl.closest('form');
      var periodStartInput = paymentPeriodForm && paymentPeriodForm.querySelector('[data-payment-period-start]');
      var periodEndInput = paymentPeriodForm && paymentPeriodForm.querySelector('[data-payment-period-end]');
      if (periodStartInput && periodEndInput) {
        periodEndInput.min = periodStartInput.value;
        periodStartInput.max = periodEndInput.value;
      }
      return;
    }
    var calendarTaskStage = event.target.closest('[data-calendar-task-stage]');
    if (calendarTaskStage) {
      updateCalendarTaskAssignees(calendarTaskStage.closest('form'));
      return;
    }
    var profilePhotoInput = event.target.closest('[data-profile-photo-input]');
    if (profilePhotoInput) {
      var photoForm = profilePhotoInput.closest('form[data-action="profile"]');
      var photoPreview = photoForm && photoForm.querySelector('[data-profile-photo]');
      var initialsPreview = photoForm && photoForm.querySelector('[data-profile-photo-initials]');
      var selectedPhoto = profilePhotoInput.files && profilePhotoInput.files[0];
      if (!photoForm || !photoPreview) return;
      if (!selectedPhoto) {
        if (photoPreview.dataset.previewUrl) URL.revokeObjectURL(photoPreview.dataset.previewUrl);
        delete photoPreview.dataset.previewUrl;
        loadProfilePhoto(activeProfile.profile_photo_path, photoPreview, initialsPreview);
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedPhoto.type) || selectedPhoto.size > 5 * 1024 * 1024) {
        profilePhotoInput.value = '';
        if (photoPreview.dataset.previewUrl) URL.revokeObjectURL(photoPreview.dataset.previewUrl);
        delete photoPreview.dataset.previewUrl;
        loadProfilePhoto(activeProfile.profile_photo_path, photoPreview, initialsPreview);
        setStatus('Choose a JPEG, PNG, or WebP image that is 5 MB or smaller.', true, photoForm);
        return;
      }
      if (photoPreview.dataset.previewUrl) URL.revokeObjectURL(photoPreview.dataset.previewUrl);
      var previewUrl = URL.createObjectURL(selectedPhoto);
      photoPreview.dataset.previewUrl = previewUrl;
      photoPreview.onload = function () {
        photoPreview.hidden = false;
        if (initialsPreview) initialsPreview.hidden = true;
      };
      photoPreview.onerror = function () {
        photoPreview.hidden = true;
        if (initialsPreview) initialsPreview.hidden = false;
        setStatus('The selected photo preview could not be displayed.', true, photoForm);
      };
      photoPreview.src = previewUrl;
      setStatus('', false, photoForm);
      return;
    }
    var explorerSpeed = event.target.closest('[data-action="explorer-speed"]');
    if (explorerSpeed) {
      if (activeProfile.role !== 'student') throw new Error('Student access is required.');
      var selectedSpeed = Number(explorerSpeed.value);
      if ([0.5, 1, 1.5, 2].indexOf(selectedSpeed) === -1) {
        setStatus('Choose one of the listed playback speeds.', true);
        return;
      }
      studentCourseState.explorerSpeed = selectedSpeed;
      if (studentCourseState.explorerPlaying) startProtocolExplorer();
      renderDashboard();
      return;
    }
    var projectFilter = event.target.closest('[data-project-filter]');
    if (projectFilter) {
      projectPipelineState[projectFilter.dataset.projectFilter] = projectFilter.value;
      projectPipelineState.page = 1;
      refreshProjectPipelineResults();
      return;
    }
    var taskFilter = event.target.closest('[data-task-filter]');
    if (taskFilter) {
      taskQueueState[taskFilter.dataset.taskFilter] = taskFilter.value;
      taskQueueState.page = 1;
      refreshOwnerTaskQueueResults();
      return;
    }
    var teamFilter = event.target.closest('[data-team-filter]');
    if (teamFilter) {
      teamDirectoryState[teamFilter.dataset.teamFilter] = teamFilter.value;
      teamDirectoryState.page = 1;
      refreshTeamDirectoryResults();
      return;
    }
    var widgetToggle = event.target.closest('[data-action="dashboard-widget-toggle"]');
    if (widgetToggle) {
      var hiddenIndex = dashboardPreferences.hidden.indexOf(widgetToggle.dataset.widget);
      if (widgetToggle.checked && hiddenIndex !== -1) dashboardPreferences.hidden.splice(hiddenIndex, 1);
      if (!widgetToggle.checked && hiddenIndex === -1) dashboardPreferences.hidden.push(widgetToggle.dataset.widget);
      saveDashboardPreferences();
      applyDashboardPreferences();
      return;
    }
    var target = event.target.closest('[data-action="set-status"], [data-action="set-next"]');
    var stepTarget = event.target.closest('[data-action="step-status"]');
    if (stepTarget) {
      var oldStatus = stepTarget.dataset.currentStatus;
      stepTarget.disabled = true;
      try {
        var stepUpdate = await client.rpc('update_project_step', {
          p_step_id: stepTarget.dataset.step,
          p_status: stepTarget.value,
          p_feedback: null
        });
        if (stepUpdate.error) {
          stepTarget.value = oldStatus;
          setStatus(stepUpdate.error.message || 'The project step could not be updated.', true);
          return;
        }
        await loadWorkspace();
        setStatus('Step updated. Project progress and activity are current.', false);
      } catch (error) {
        stepTarget.value = oldStatus;
        setStatus(error.message || 'The project step could not be updated.', true);
      } finally {
        if (document.body.contains(stepTarget)) stepTarget.disabled = false;
      }
      return;
    }
    if (!target || (activeProfile.role !== 'owner' && activeProfile.role !== 'freelancer')) return;
    var project = projectCache.find(function (item) { return item.id === target.dataset.project; });
    if (project) project[target.dataset.action === 'set-status' ? 'status' : 'next_action'] = target.value;
  }

  async function onSession(session) {
    if (!session) {
      unsubscribeProgressUpdates();
      unsubscribeProfileAccessUpdates();
      activeProfile = null;
      serviceCart = [];
      currentPortalPage = 'dashboard';
      selectedTeamConversation = 'group';
      projectPipelineState = { query: '', status: 'all', category: 'all', assignee: 'all', sort: 'attention', page: 1 };
      projectPipelineView = 'list';
      projectViewStorageKey = '';
      taskQueueState = { query: '', status: 'open', assignee: 'all', due: 'all', sort: 'due', page: 1 };
      teamDirectoryState = { query: '', role: 'all', page: 1 };
      notificationStorageKey = '';
      notificationState = { read: [], archived: [], showEarlier: false, showAll: false };
      renderSignIn();
      return;
    }
    activeProfile = { id: session.user.id, email: session.user.email };
    subscribeProfileAccessUpdates();
    loadPortalPreferences(activeProfile.id);
    try {
      await loadWorkspace();
      if (activeProfile && activeProfile.portal_access && !activeProfile.staffAgreementPending) subscribeProgressUpdates();
      else unsubscribeProgressUpdates();
    } catch (error) {
      if (activeProfile && activeProfile.portal_access === false) {
        renderPortalAccessPending();
        return;
      }
      renderShell('<div class="client-desk-notice"><div><strong>Workspace could not load</strong><p>' + escapeHtml(error.message || 'Please refresh and try again.') + '</p></div></div>', activeProfile);
    }
  }

  window.initClientDesk = function () {
    portalRoot = document.getElementById('clientDeskApp');
    if (!portalRoot) return;
    initializeAuthClient().then(function (authClient) {
      return authClient.auth.getSession();
    }).then(function (response) {
      if (response.error) throw response.error;
      updateSiteAccountAvatar(response.data.session && response.data.session.user);
      onSession(response.data.session);
    }).catch(function (error) {
      showSetupRequired(error.message);
    });
  };

  function publicAnnouncementIsActive(announcement) {
    var now = Date.now();
    var publishedAt = new Date(announcement.published_at).getTime();
    var expiresAt = announcement.expires_at ? new Date(announcement.expires_at).getTime() : null;
    return announcement.is_published
      && (announcement.audience === 'public' || announcement.audience === 'both')
      && Number.isFinite(publishedAt)
      && publishedAt <= now
      && (expiresAt === null || (Number.isFinite(expiresAt) && expiresAt > now));
  }

  function onClientPortalRoute() {
    return /^#\/client-desk(?:[/?]|$)/.test(window.location.hash);
  }

  var activeBrandTransition = null;
  var brandTransitionTimer = null;

  function isBrandPortalLocation() {
    if (onClientPortalRoute()) return true;
    return new URLSearchParams(window.location.search).has('portalPage')
      && /^#portal-/.test(window.location.hash);
  }

  function clearBrandTransitionTimers() {
    if (brandTransitionTimer !== null) window.clearTimeout(brandTransitionTimer);
    brandTransitionTimer = null;
  }

  function removeBrandTransition(transition) {
    clearBrandTransitionTimers();
    if (transition && transition.parentNode) transition.parentNode.removeChild(transition);
    if (activeBrandTransition === transition) activeBrandTransition = null;
  }

  function showBrandTransition(isEnteringPortal) {
    if (activeBrandTransition) removeBrandTransition(activeBrandTransition);
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var transition = document.createElement('div');
    transition.className = 'site-brand-transition ' + (isEnteringPortal ? 'is-entering' : 'is-leaving');
    transition.innerHTML =
      '<div class="site-brand-transition-card">' +
        '<div class="site-lobby-brand-bar"><img class="site-lobby-brand-logo" src="assets/fixerctrl-logo.png" alt=""></div>' +
        '<div class="site-brand-transition-content">' +
          '<div class="site-brand-transition-logo">' +
            '<img class="site-brand-transition-mark site-brand-transition-fixer" src="assets/fixerctrl-transition-ctrl.png" alt="">' +
            '<img class="site-brand-transition-mark site-brand-transition-button site-brand-transition-ctrl" src="assets/fixerctrl-transition-ctrl.png" alt="">' +
            '<img class="site-brand-transition-mark site-brand-transition-button site-brand-transition-backspace" src="assets/fixerctrl-transition-backspace.png" alt="">' +
            '<svg class="site-brand-transition-cursor" viewBox="0 0 32 40" aria-hidden="true" focusable="false">' +
              '<path d="M3 2v27l7-7 5 12 5-2-5-12h10L3 2Z"/>' +
            '</svg>' +
          '</div>' +
          '<div class="site-brand-transition-loading">' +
            '<span class="site-brand-transition-spinner" aria-hidden="true"></span>' +
            '<p class="site-brand-transition-status" role="status" aria-live="polite">' +
              (isEnteringPortal ? 'Loading your portal...' : 'Returning to the main site...') +
            '</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(transition);
    activeBrandTransition = transition;

    if (reduceMotion) {
      transition.classList.add('is-static');
      brandTransitionTimer = window.setTimeout(function () {
        removeBrandTransition(transition);
      }, 900);
      return;
    }

    var started = false;
    function begin() {
      if (started || activeBrandTransition !== transition) return;
      started = true;
      window.requestAnimationFrame(function () {
        if (activeBrandTransition !== transition) return;
        transition.classList.add('is-active');
        brandTransitionTimer = window.setTimeout(function () {
          if (activeBrandTransition !== transition) return;
          transition.classList.add('is-dismissing');
          brandTransitionTimer = window.setTimeout(function () {
            removeBrandTransition(transition);
          }, 450);
        }, 3500);
      });
    }
    begin();
  }

  function initializeBrandTransitions() {
    var wasInPortal = isBrandPortalLocation();
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest && event.target.closest('a[href]');
      if (!link || !/^#\/client-desk(?:[/?]|$)/.test(link.getAttribute('href')) || wasInPortal) return;
      showBrandTransition(true);
    }, true);
    window.addEventListener('hashchange', function () {
      var isInPortal = isBrandPortalLocation();
      if (isInPortal === wasInPortal) return;
      wasInPortal = isInPortal;
      if (activeBrandTransition && activeBrandTransition.classList.contains(isInPortal ? 'is-entering' : 'is-leaving')) return;
      showBrandTransition(isInPortal);
    });
  }

  function dismissPublicAnnouncement(announcementId) {
    if (publicAnnouncementDismissed.indexOf(announcementId) === -1) {
      publicAnnouncementDismissed.push(announcementId);
      try {
        localStorage.setItem('fixerctrl.site-announcements.dismissed.v1', JSON.stringify(publicAnnouncementDismissed.slice(-1000)));
      } catch (error) {
        console.error('This announcement dismissal could not be saved in browser storage.', error);
      }
    }
    var bubble = document.getElementById('siteAnnouncementBubble');
    if (bubble && bubble.dataset.announcementId === announcementId) bubble.remove();
    window.setTimeout(showPublicAnnouncement, 500);
  }

  function closePublicAnnouncementOutside(event) {
    var bubble = document.getElementById('siteAnnouncementBubble');
    if (!bubble || bubble.contains(event.target)) return;
    var announcementId = bubble.dataset.announcementId;
    if (announcementId && publicAnnouncementClosed.indexOf(announcementId) === -1) publicAnnouncementClosed.push(announcementId);
    bubble.remove();
  }

  function showPublicAnnouncement() {
    var existing = document.getElementById('siteAnnouncementBubble');
    if (onClientPortalRoute() || document.visibilityState === 'hidden') {
      if (existing) existing.remove();
      return;
    }
    if (existing) {
      var current = publicAnnouncementRows.find(function (row) { return row.id === existing.dataset.announcementId; });
      if (current && publicAnnouncementIsActive(current) && publicAnnouncementDismissed.indexOf(current.id) === -1 && publicAnnouncementClosed.indexOf(current.id) === -1) return;
      existing.remove();
    }
    var announcement = publicAnnouncementRows.find(function (row) {
      return publicAnnouncementIsActive(row) && publicAnnouncementDismissed.indexOf(row.id) === -1 && publicAnnouncementClosed.indexOf(row.id) === -1;
    });
    if (!announcement) return;

    var destination;
    var external = false;
    try {
      if (typeof announcement.href !== 'string') throw new Error('Announcement destinations must be a site route or HTTPS link.');
      if (announcement.href.indexOf('#/') === 0) destination = announcement.href;
      else {
        var parsedDestination = new URL(announcement.href);
        if (parsedDestination.protocol !== 'https:' || parsedDestination.username || parsedDestination.password) {
          throw new Error('Announcement destinations must use an internal route or HTTPS.');
        }
        destination = parsedDestination.href;
        external = true;
      }
    } catch (error) {
      console.error('An announcement has an invalid destination and was not shown.', error);
      return;
    }

    var bubble = document.createElement('aside');
    bubble.id = 'siteAnnouncementBubble';
    bubble.className = 'site-announcement-bubble';
    bubble.dataset.announcementId = announcement.id;
    bubble.setAttribute('role', 'status');
    bubble.setAttribute('aria-live', 'polite');
    bubble.setAttribute('aria-atomic', 'true');
    var copy = document.createElement('div');
    copy.className = 'site-announcement-copy';
    var kicker = document.createElement('p');
    kicker.className = 'site-announcement-kicker';
    kicker.textContent = 'FixerCtrl update';
    var title = document.createElement('h2');
    title.textContent = announcement.title;
    var body = document.createElement('p');
    body.className = 'site-announcement-body';
    body.textContent = announcement.body;
    var link = document.createElement('a');
    link.className = 'site-announcement-link';
    link.href = destination;
    link.textContent = announcement.link_label;
    if (external) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.addEventListener('click', function () { dismissPublicAnnouncement(announcement.id); });
    copy.appendChild(kicker);
    copy.appendChild(title);
    copy.appendChild(body);
    copy.appendChild(link);
    var close = document.createElement('button');
    close.className = 'site-announcement-dismiss';
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss this announcement');
    close.textContent = '×';
    close.addEventListener('click', function () { dismissPublicAnnouncement(announcement.id); });
    bubble.appendChild(copy);
    bubble.appendChild(close);
    document.body.appendChild(bubble);
  }

  async function refreshPublicAnnouncements() {
    var config = window.FIXERCTRL_PORTAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey || onClientPortalRoute() || publicAnnouncementLoading) return;
    publicAnnouncementLoading = true;
    try {
      var now = new Date().toISOString();
      var query = new URLSearchParams({
        select: 'id,title,body,link_label,href,audience,published_at,expires_at,is_published',
        audience: 'in.(public,both)',
        is_published: 'eq.true',
        published_at: 'lte.' + now,
        or: '(expires_at.is.null,expires_at.gt.' + now + ')',
        order: 'published_at.asc,created_at.asc'
      });
      var endpoint = config.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/site_announcements?' + query.toString();
      var response = await fetch(endpoint, {
        cache: 'no-store',
        headers: {
          apikey: config.supabaseAnonKey,
          Authorization: 'Bearer ' + config.supabaseAnonKey,
          Accept: 'application/json'
        }
      });
      if (!response.ok) throw new Error('Announcement request failed with HTTP ' + response.status + '.');
      var announcements = await response.json();
      if (!Array.isArray(announcements)) throw new Error('The announcement service returned an invalid response.');
      publicAnnouncementRows = announcements;
      publicAnnouncementHasLoaded = true;
      showPublicAnnouncement();
    } catch (error) {
      console.error('Site announcements could not be refreshed.', error);
    } finally {
      publicAnnouncementLoading = false;
    }
  }

  function initializePublicAnnouncements() {
    var config = window.FIXERCTRL_PORTAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      console.error('Site announcements could not start because the portal backend configuration is missing.');
      return;
    }
    try {
      var storedDismissals = JSON.parse(localStorage.getItem('fixerctrl.site-announcements.dismissed.v1') || '[]');
      if (Array.isArray(storedDismissals)) {
        publicAnnouncementDismissed = storedDismissals.filter(function (id) { return typeof id === 'string'; }).slice(-1000);
      }
    } catch (error) {
      console.error('Saved announcement dismissals could not be read.', error);
    }
    window.addEventListener('hashchange', function () {
      if (onClientPortalRoute()) showPublicAnnouncement();
      else if (!publicAnnouncementHasLoaded) refreshPublicAnnouncements();
      else showPublicAnnouncement();
    });
    document.addEventListener('pointerdown', closePublicAnnouncementOutside);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !onClientPortalRoute()) refreshPublicAnnouncements();
    });
    window.setInterval(function () {
      if (!document.hidden && !onClientPortalRoute()) refreshPublicAnnouncements();
    }, 120000);
    if (!onClientPortalRoute()) refreshPublicAnnouncements();
  }

  function initializeSiteWelcome() {
    var dismissedThisVisit = false;
    var dialog = document.createElement('dialog');
    dialog.className = 'site-welcome-dialog';
    dialog.setAttribute('aria-labelledby', 'siteWelcomeTitle');
    dialog.setAttribute('aria-describedby', 'siteWelcomeDescription');
    dialog.innerHTML =
      '<div class="site-lobby-brand-bar"><img class="site-lobby-brand-logo" src="assets/fixerctrl-logo.png" alt="FixerCtrl"></div>' +
      '<div class="site-welcome-frame">' +
        '<section class="site-welcome-content">' +
          '<p class="site-welcome-kicker">A DIGITAL WORKSHOP</p>' +
          '<h2 id="siteWelcomeTitle">Curious what we can fix?</h2>' +
          '<p id="siteWelcomeDescription" class="site-welcome-description">Practical IT, web, and security for people with ideas.</p>' +
          '<p class="site-welcome-prompt">Choose your look</p>' +
          '<div class="site-welcome-themes" role="group" aria-label="Choose a site theme">' +
              '<button class="site-welcome-theme" type="button" data-welcome-theme="dark" aria-pressed="false"><strong>Dark mode</strong></button>' +
              '<button class="site-welcome-theme" type="button" data-welcome-theme="light" aria-pressed="false"><strong>Light mode</strong></button>' +
          '</div>' +
          '<div class="site-welcome-actions"><a class="site-welcome-action site-welcome-action-primary" href="#/" data-welcome-close-link>Enter the actual website</a></div>' +
        '</section>' +
      '</div>';
    document.body.appendChild(dialog);

    function closeWelcome() {
      dismissedThisVisit = true;
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      else dialog.removeAttribute('open');
      document.body.classList.remove('site-welcome-fallback-open');
    }

    function syncThemeChoices() {
      var currentTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      var themeChoices = dialog.querySelector('.site-welcome-themes');
      if (themeChoices) themeChoices.dataset.selectedTheme = currentTheme;
      dialog.querySelectorAll('[data-welcome-theme]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.welcomeTheme === currentTheme));
      });
    }

    function showWelcomeIfDue() {
      if (onClientPortalRoute() || dismissedThisVisit || dialog.open) return;
      syncThemeChoices();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else {
        document.body.classList.add('site-welcome-fallback-open');
        dialog.setAttribute('open', '');
      }
    }

    dialog.querySelectorAll('[data-welcome-theme]').forEach(function (button) {
      button.addEventListener('click', function () {
        window.dispatchEvent(new CustomEvent('fixerctrl:themechange', { detail: button.dataset.welcomeTheme }));
        syncThemeChoices();
      });
    });
    dialog.querySelectorAll('[data-welcome-close-link]').forEach(function (link) {
      link.addEventListener('click', closeWelcome);
    });
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeWelcome();
    });
    window.addEventListener('fixerctrl:themechange', syncThemeChoices);
    window.addEventListener('hashchange', function () {
      if (dialog.open) closeWelcome();
      else if (!onClientPortalRoute() && !dialog.open) showWelcomeIfDue();
    });
    window.setTimeout(showWelcomeIfDue, 250);
  }

  initializeBrandTransitions();
  initializeSiteAccountAvatar();
  initializeSiteWelcome();
  initializePublicAnnouncements();
  document.addEventListener('click', handleAction);
  document.addEventListener('click', handlePortalPageNavigation);
  document.addEventListener('click', handlePortalNavigation);
  document.addEventListener('click', handleOutsideClick);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handlePortalSearch);
  document.addEventListener('keydown', handlePortalKeydown);
  window.addEventListener('popstate', handlePortalPagePopState);
})();
