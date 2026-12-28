(function () {
  'use strict';

  var client = null;
  var portalRoot = null;
  var activeProfile = null;
  var progressChannel = null;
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
      { label: 'Team Communication', icon: 'messages', page: 'communication', mobilePrimary: true },
      { label: 'Announcements', icon: 'bell', page: 'announcements', mobileGroup: 'People', mobileDescription: 'Publish updates for portal users.' },
      { label: 'Calendar', icon: 'calendar', page: 'calendar', mobileGroup: 'Work', mobileDescription: 'See upcoming work and deadlines.' },
      { label: 'Analytics & Reports', icon: 'finance', page: 'analytics', mobileGroup: 'Business', mobileDescription: 'Review pipeline and performance.' },
      { label: 'Finance', icon: 'finance', page: 'finance', mobileGroup: 'Business', mobileDescription: 'Manage invoices and billing.' },
      { label: 'Settings', icon: 'settings', page: 'settings', mobileGroup: 'Workspace', mobileDescription: 'Adjust workspace preferences.' }
    ];
    if (profile.role === 'freelancer') return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'My Tasks', icon: 'tasks', page: 'tasks', mobilePrimary: true },
      { label: 'Performance', icon: 'finance', page: 'performance', mobileGroup: 'My workspace', mobileDescription: 'Review progress and completed work.' },
      { label: 'Documents', icon: 'files', page: 'documents', mobileGroup: 'My workspace', mobileDescription: 'Open files shared on assigned projects.' },
      { label: 'Team Communication', icon: 'messages', page: 'communication', mobilePrimary: true },
      { label: 'Calendar', icon: 'calendar', page: 'calendar', mobilePrimary: true },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'My workspace', mobileDescription: 'Review your account details.' }
    ];
    if (profile.role === 'student') return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'Learn', icon: 'projects', page: 'course', mobilePrimary: true },
      { label: 'Practice', icon: 'tasks', page: 'practice', mobilePrimary: true },
      { label: 'Resources', icon: 'files', page: 'resources', mobileGroup: 'Study tools', mobileDescription: 'Notes, labs, flashcards, and references.' },
      { label: 'Progress', icon: 'finance', page: 'progress', mobileGroup: 'Study tools', mobileDescription: 'Track readiness and completed lessons.' },
      { label: 'Profile', icon: 'team', page: 'profile', mobileGroup: 'Account', mobileDescription: 'Review your student account.' }
    ];
    return [
      { label: 'Dashboard', icon: 'home', page: 'dashboard', mobilePrimary: true },
      { label: 'Services', icon: 'services', page: 'services', mobilePrimary: true },
      { label: 'Projects', icon: 'projects', page: 'projects', mobilePrimary: true },
      { label: 'Documents', icon: 'files', page: 'documents', mobileGroup: 'Your project', mobileDescription: 'Open shared files and deliverables.' },
      { label: 'Messages', icon: 'messages', page: 'messages', mobilePrimary: true },
      { label: 'Invoices & Payments', icon: 'billing', page: 'billing', mobileGroup: 'Your project', mobileDescription: 'Review quotes, invoices, and payment status.' },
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
    return '<a class="client-desk-nav-link' + primaryClass + '" aria-label="' + escapeHtml(item.label) + '" title="' + escapeHtml(item.label) + '" ' + attributes + current + '>' + portalIcon(item.icon) + '<span>' + escapeHtml(item.label) + '</span>' + description + '</a>';
  }

  function renderNavigationLinks(navigation) {
    return navigation.map(function (item) { return renderPortalNavItem(item); }).join('');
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
        var initialsText = String(message.author_display_name || 'TM').trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0).toUpperCase(); }).join('');
        var attachments = (relatedData.teamAttachments || []).filter(function (attachment) { return attachment.message_id === message.id; });
        var attachmentMarkup = attachments.map(function (attachment) {
          var preview = attachment.content_type && attachment.content_type.indexOf('image/') === 0 && attachment.signed_url
            ? '<img src="' + escapeHtml(attachment.signed_url) + '" alt="' + escapeHtml(attachment.file_name) + '" loading="lazy">'
            : '';
          return '<a class="client-desk-chat-attachment" href="' + escapeHtml(attachment.signed_url || '#') + '" target="_blank" rel="noopener noreferrer">' + preview + '<span>' + escapeHtml(attachment.file_name) + '</span></a><small class="client-desk-attachment-expiry">Available until ' + escapeHtml(dateLabel(attachment.expires_at)) + '</small>';
        }).join('');
        return separator + '<li class="client-desk-chat-message' + (own ? ' is-own' : '') + '" id="teamMessage-' + escapeHtml(message.id) + '"><span class="client-desk-chat-avatar" aria-hidden="true">' + escapeHtml(initialsText || 'TM') + '</span><div class="client-desk-chat-bubble"><div class="client-desk-chat-meta"><strong>' + escapeHtml(own ? 'You' : message.author_display_name || 'Team member') + '</strong><time datetime="' + escapeHtml(message.created_at) + '">' + escapeHtml(new Intl.DateTimeFormat('en-ZA', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(message.created_at))) + '</time></div>' + (message.body ? '<p>' + escapeHtml(message.body) + '</p>' : '') + (attachmentMarkup ? '<div class="client-desk-chat-attachments">' + attachmentMarkup + '</div>' : '') + '</div></li>';
      }).join('');
    } else {
      chatItems = '<li class="client-desk-chat-empty">No messages here yet. Start the conversation with a clear update or question.</li>';
    }
    var conversationRows = [{
      id: 'group',
      name: 'General',
      description: 'Staff group',
      avatar: 'FC',
      isGroup: true
    }].concat(directory.map(function (entry) {
      return { id: entry.id, name: entry.display_name || entry.email, description: 'Direct message', avatar: initials(entry), isGroup: false };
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
      return '<button type="button" class="client-desk-conversation' + (entry.id === conversation ? ' is-selected' : '') + '" data-action="select-conversation" data-conversation="' + escapeHtml(entry.id) + '" aria-current="' + (entry.id === conversation ? 'true' : 'false') + '"><span class="client-desk-chat-avatar" aria-hidden="true">' + escapeHtml(entry.avatar) + '</span><span><strong>' + escapeHtml(entry.name) + '</strong><small>' + escapeHtml(preview) + '</small></span><time>' + (latest ? escapeHtml(new Intl.DateTimeFormat('en-ZA', { timeStyle: 'short' }).format(new Date(latest.created_at))) : '') + '</time></button>';
    }).join('') + '<p class="client-desk-chat-empty" data-team-chat-empty' + (visibleConversations.length ? ' hidden' : '') + '>No conversations match your search.</p>';
    var mentionPicker = conversation === 'group' && directory.length
      ? '<div class="client-desk-mention-picker"><label class="client-desk-label" for="teamMentionSelect">Tag a teammate</label><div><select id="teamMentionSelect" data-mention-select><option value="">Select a teammate</option>' + directory.map(function (entry) {
        return '<option value="' + escapeHtml(entry.id) + '">' + escapeHtml(entry.display_name) + '</option>';
      }).join('') + '</select><button class="btn ghost" type="button" data-action="insert-mention">Insert @ mention</button></div><div class="client-desk-mention-tags" data-mention-tags></div></div>'
      : '';
    var title = person ? person.display_name || person.email : 'General';
    var draft = pendingTeamMessageDraft;
    pendingTeamMessageDraft = '';
    return '<section class="client-desk-team-communication" id="clientDeskTeamCommunication" data-portal-section="teamCommunication"><div class="client-desk-chat-layout' + (teamChatMobileOpen ? ' is-mobile-open' : '') + '"><aside class="client-desk-chat-sidebar"><div class="client-desk-chat-list-heading"><h2>Messages</h2><button class="btn ghost" type="button" data-action="new-chat">New Chat</button></div><label class="client-desk-chat-search"><span class="sr-only">Search conversations</span><input type="search" data-team-chat-search value="' + escapeHtml(teamChatSearch) + '" placeholder="Search conversations"></label><div class="client-desk-chat-filters" role="group" aria-label="Filter conversations">' + ['all', 'groups', 'direct'].map(function (tab) { return '<button type="button" data-action="chat-filter" data-filter="' + tab + '" aria-pressed="' + (selectedTeamChatTab === tab) + '">' + (tab === 'all' ? 'All' : tab === 'groups' ? 'Groups' : 'Direct') + '</button>'; }).join('') + '</div><div class="client-desk-chat-conversations">' + conversations + '</div></aside><div class="client-desk-chat-main"><header><button class="client-desk-chat-back" type="button" data-action="chat-back" aria-label="Back to conversations">←</button><div class="client-desk-chat-avatar" aria-hidden="true">' + (person ? escapeHtml(initials(person)) : 'FC') + '</div><div><h2>' + escapeHtml(title) + '</h2><p>' + (person ? 'Direct message' : 'Staff group conversation') + '</p></div></header><ol class="client-desk-team-message-list" aria-live="polite">' + chatItems + '</ol><form class="client-desk-message-form client-desk-chat-compose" data-action="team-message" data-recipient="' + (person ? escapeHtml(person.id) : '') + '"><div class="client-desk-chat-compose-row"><textarea id="teamMessage" name="body" maxlength="4000" placeholder="Write a message..." rows="1">' + escapeHtml(draft) + '</textarea><button class="btn" type="submit">Send</button></div><details class="client-desk-chat-more"><summary>Attach file or mention</summary>' + mentionPicker + '<label class="client-desk-label" for="teamAttachment">Attachment (removed after 30 days)</label><input id="teamAttachment" name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><p class="client-desk-footnote">Only tagged teammates receive a group-message notification.</p></details><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></div></div></section>';
  }

  function portalPageTitle(page) {
    var labels = {
      dashboard: 'Dashboard',
      projects: activeProfile.role === 'freelancer' ? 'My Tasks' : 'Projects',
      course: 'Network+ Course',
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
      owner: ['dashboard', 'projects', 'tasks', 'clients', 'team', 'communication', 'announcements', 'calendar', 'analytics', 'finance', 'settings'],
      freelancer: ['dashboard', 'tasks', 'performance', 'documents', 'communication', 'calendar', 'profile'],
      customer: ['dashboard', 'services', 'projects', 'documents', 'messages', 'billing', 'profile'],
      student: ['dashboard', 'course', 'practice', 'resources', 'progress', 'profile']
    };
    return Boolean(allowed[role] && allowed[role].indexOf(page) !== -1);
  }

  function renderCalendar() {
    var firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    var gridStart = new Date(firstDay);
    gridStart.setDate(firstDay.getDate() - firstDay.getDay());
    var lastDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
    var gridEnd = new Date(lastDay);
    gridEnd.setDate(lastDay.getDate() + (6 - lastDay.getDay()));
    var taskSteps = (relatedData.steps || []).filter(function (step) {
      if (!step.due_at || step.status === 'done') return false;
      return activeProfile.role === 'owner' || step.owner_id === activeProfile.id;
    });
    var days = [];
    for (var day = new Date(gridStart); day <= gridEnd; day.setDate(day.getDate() + 1)) {
      var date = new Date(day);
      var key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      var due = taskSteps.filter(function (step) { return String(step.due_at).slice(0, 10) === key; });
      var cells = due.slice(0, 3).map(function (step) {
        var projectPage = activeProfile.role === 'freelancer' ? 'tasks' : 'projects';
        return '<a href="#portal-' + projectPage + '" data-portal-page="' + projectPage + '" data-open-project="' + escapeHtml(step.project_id) + '" data-open-section="deliverables" data-open-step="' + escapeHtml(step.id) + '" title="' + escapeHtml(step.title) + '">' + escapeHtml(step.title) + '</a>';
      }).join('');
      if (due.length > 3) cells += '<small>+' + (due.length - 3) + ' more</small>';
      days.push('<div class="client-desk-calendar-day' + (date.getMonth() === calendarMonth.getMonth() ? '' : ' is-outside') + (key === new Date().toISOString().slice(0, 10) ? ' is-today' : '') + '"><strong>' + date.getDate() + '</strong>' + cells + '</div>');
    }
    return '<section class="client-desk-calendar"><div class="client-desk-calendar-heading"><button class="btn ghost" type="button" data-action="calendar-prev" aria-label="Previous month">‹</button><h2>' + escapeHtml(new Intl.DateTimeFormat('en-ZA', { month: 'long', year: 'numeric' }).format(calendarMonth)) + '</h2><button class="btn ghost" type="button" data-action="calendar-next" aria-label="Next month">›</button></div><div class="client-desk-calendar-grid" role="grid">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (name) { return '<div class="client-desk-calendar-weekday" role="columnheader">' + name + '</div>'; }).join('') + days.join('') + '</div><p class="client-desk-footnote">' + (activeProfile.role === 'owner' ? 'Scheduled project steps across the team.' : 'Your assigned steps with due dates.') + ' Select a task to open its project.</p></section>';
  }

  function renderMobileNavigation(navigation) {
    var primary = navigation.filter(function (item) { return item.mobilePrimary; });
    var secondary = navigation.filter(function (item) { return !item.mobilePrimary; });
    var groups = [];
    secondary.forEach(function (item) {
      var label = item.mobileGroup || 'More';
      var group = groups.find(function (entry) { return entry.label === label; });
      if (!group) {
        group = { label: label, items: [] };
        groups.push(group);
      }
      group.items.push(item);
    });
    var currentSecondary = secondary.find(function (item) { return item.page === currentPortalPage; });
    var moreLabel = currentSecondary ? 'More, current section: ' + currentSecondary.label : 'More sections';
    var moreDescription = activeProfile.role === 'customer'
      ? 'Project files, payments, and support.'
      : 'Additional tools for your workspace.';
    return '<nav class="client-desk-mobile-nav" aria-label="Main portal navigation">' + primary.map(function (item) { return renderPortalNavItem(item); }).join('') +
      (secondary.length ? '<details class="client-desk-mobile-more"><summary class="client-desk-nav-link' + (currentSecondary ? ' is-active' : '') + '"' + (currentSecondary ? ' aria-current="page"' : '') + ' aria-label="' + escapeHtml(moreLabel) + '">' + portalIcon('more') + '<span>More</span></summary><button class="client-desk-mobile-more-backdrop" type="button" data-action="close-mobile-more" aria-label="Close more menu" aria-hidden="true" tabindex="-1"></button><div class="client-desk-mobile-more-sheet"><header><div><h2>More options</h2><p>' + escapeHtml(moreDescription) + '</p></div><button type="button" data-action="close-mobile-more">Close</button></header><nav class="client-desk-mobile-more-links" aria-label="More portal sections">' + groups.map(function (group) {
        return '<section class="client-desk-mobile-more-group"><h3>' + escapeHtml(group.label) + '</h3>' + group.items.map(function (item) { return renderPortalNavItem(item, true); }).join('') + '</section>';
      }).join('') + '</nav></div></details>' : '') + '</nav>';
  }

  function initials(profile) {
    var words = String(profile && (profile.display_name || profile.email) || 'FC').trim().split(/[\s@._-]+/).filter(Boolean);
    return words.slice(0, 2).map(function (word) { return word.charAt(0).toUpperCase(); }).join('') || 'FC';
  }

  function notificationEvents() {
    var events = (relatedData.events || []).slice();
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
      return event.event_kind !== 'team_mention';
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
    var portalTitle = !profile || profile.role === 'customer' || profile.role === 'deleted' ? 'Client Portal' : profile.role === 'freelancer' ? 'Staff Portal' : profile.role === 'student' ? 'Student Portal' : 'Management Portal';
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
    var portalHeader = '<header class="client-desk-portal-header"><div class="client-desk-portal-heading"><p class="client-desk-kicker">Private project workspace</p><h1>' + portalTitle + '</h1><p>' + portalDescription + '</p></div>' + secureIndicator + '</header>';
    if (!profile || !navigation.length) {
      portalRoot.innerHTML = '<div class="client-desk-app" data-theme="' + portalTheme + '">' + portalHeader + '<main class="client-desk-main-content">' + content + '</main>' + portalFooter() + '</div>';
      return;
    }

    var navLinks = renderNavigationLinks(navigation);
    var mobileNav = renderMobileNavigation(navigation);
    var searchLabel = currentPortalPage === 'tasks' ? 'Search task title, project, or staff'
      : currentPortalPage === 'team' ? 'Search team name or email' : 'Search projects, clients, or staff';
    var searchablePage = currentPortalPage === 'projects' || currentPortalPage === 'tasks' || currentPortalPage === 'team';
    var searchValue = currentPortalPage === 'tasks' && profile.role === 'owner'
      ? taskQueueState.query
      : currentPortalPage === 'projects' ? projectPipelineState.query
        : currentPortalPage === 'team' ? teamDirectoryState.query : '';
    var search = searchablePage ? '<div class="field search client-desk-toolbar-search"><label for="portalSearch">' + searchLabel + '</label><div class="search-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="5.5"></circle><path d="M16 16L21 21"></path></svg><input id="portalSearch" type="search" data-portal-search value="' + escapeHtml(searchValue) + '" placeholder="' + searchLabel + '" aria-keyshortcuts="Control+K Meta+K"></div></div>' : '';
    var notifications = renderNotifications(profile);
    var currentLabel = portalPageTitle(currentPortalPage);
    var accountMenu = '<details class="client-desk-user-menu" id="clientDeskProfile"><summary><span class="client-desk-avatar" aria-hidden="true">' + escapeHtml(initials(profile)) + '</span><span><strong>' + escapeHtml(name) + '</strong><small>' + escapeHtml(role) + '</small></span><span class="client-desk-menu-chevron" aria-hidden="true">⌄</span></summary><div class="client-desk-user-popover"><p>' + escapeHtml(profile.email || '') + '</p><button type="button" data-action="theme">' + portalIcon(portalTheme === 'light' ? 'moon' : 'sun') + (portalTheme === 'light' ? 'Use dark appearance' : 'Use light appearance') + '</button><button type="button" data-action="signout">Sign Out</button></div></details>';
    portalRoot.innerHTML = '<div class="client-desk-app" data-theme="' + portalTheme + '">' + portalHeader + '<nav class="client-desk-workspace-nav" aria-label="Portal sections">' + navLinks + '</nav><div class="client-desk-toolbar">' + search + '<div class="client-desk-top-actions"><div class="client-desk-notification-wrap"><button class="client-desk-icon-button" type="button" data-action="notifications" aria-label="Recent project updates" aria-expanded="false">' + portalIcon('bell') + '<span class="client-desk-notification-count" aria-label="' + recentActivityCount() + ' unread updates">' + (recentActivityCount() || '') + '</span></button>' + notifications + '</div><a class="client-desk-icon-button client-desk-help-button" href="#/contact" aria-label="Contact support">' + portalIcon('help') + '</a>' + accountMenu + '</div></div><div class="client-desk-breadcrumb"><a href="#portal-dashboard" data-portal-page="dashboard" data-back-dashboard' + (currentLabel === 'Dashboard' || currentLabel === 'Overview' ? ' hidden' : '') + '>Back to Dashboard</a><span>Portal</span><span aria-hidden="true">/</span><strong data-current-section>' + escapeHtml(currentLabel) + '</strong></div><main class="client-desk-main-content">' + content + '</main>' + portalFooter() + mobileNav + '</div>';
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

  function loadSupabase(done) {
    if (window.supabase && window.supabase.createClient) return done();
    var existing = document.querySelector('script[data-supabase-client]');
    if (existing) {
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', function () { showSetupRequired('Secure sign-in could not be loaded. Check your connection and try again.'); }, { once: true });
      return;
    }
    var script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0';
    script.integrity = 'sha384-gnyZit14c5lnGcarmA166QQjjJXpucw25ogZXuwH3HxxY904zHkBqmxVpelsPorb';
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.dataset.supabaseClient = 'true';
    script.onload = done;
    script.onerror = function () { showSetupRequired('Secure sign-in could not be loaded. Check your connection and try again.'); };
    document.head.appendChild(script);
  }

  function renderSignIn() {
    renderShell('<div class="client-desk-form"><p class="client-desk-kicker">Secure Portal Access</p><h2>Sign In</h2>' +
      '<p>Choose the workspace you need. Your account type controls the tools and pages you can access.</p>' +
      '<div class="client-desk-account-choice" role="group" aria-label="Choose account type"><button type="button" class="btn" data-action="choose-account-type" data-account-type="customer">I am a Client</button><button type="button" class="btn ghost" data-action="choose-account-type" data-account-type="student">I am a Student</button></div>' +
      '<form class="client-desk-message-form" data-action="signin"><div class="field"><label class="client-desk-label" for="portalEmail">Email address</label><input id="portalEmail" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></div>' +
      '<div class="field"><label class="client-desk-label" for="portalPassword">Password</label><input id="portalPassword" name="password" type="password" autocomplete="current-password" required></div>' +
      '<button class="btn" type="submit">Sign in</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form>' +
      '<details class="client-desk-card"><summary><strong>New to the portal? Create an Account</strong></summary><form class="client-desk-message-form" data-action="signup">' +
      '<div class="field"><label class="client-desk-label" for="signupName">Your name</label><input id="signupName" name="name" type="text" autocomplete="name" maxlength="100" required></div>' +
      '<div class="field"><label class="client-desk-label" for="signupEmail">Email address</label><input id="signupEmail" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></div>' +
      '<div class="field"><label class="client-desk-label" for="signupPassword">Create a password</label><input id="signupPassword" name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div class="field"><label class="client-desk-label" for="signupRole">Account type</label><select id="signupRole" name="portal_role"><option value="customer">Client</option><option value="student">Student</option></select></div>' +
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
    return (relatedData.steps || []).filter(function (row) { return row.stage_id === stageId; });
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
    var allSteps = (relatedData.steps || []).filter(function (step) { return step.project_id === project.id; });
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
    var reviewStep = (relatedData.steps || []).find(function (step) { return step.project_id === project.id && step.status === 'in_review'; });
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
    return '<article class="client-desk-staff-task"><div class="client-desk-staff-task-head"><div><h3>' + escapeHtml(step.title) + '</h3><p>' + escapeHtml(project ? project.title : 'Project') + (step.due_at ? ' · Due ' + escapeHtml(dateLabel(step.due_at)) : '') + '</p></div></div>' + tracker + nextAction + '<details class="client-desk-more-options"><summary>Details</summary><p class="client-desk-footnote">Current status: ' + escapeHtml(stepStatusLabel(step.status)) + (step.owner_display_name ? ' · Assigned to ' + escapeHtml(step.owner_display_name) : '') + '</p>' + (step.review_feedback ? '<p>' + escapeHtml(step.review_feedback) + '</p>' : '') + '</details></article>';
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
        ? '<div class="client-desk-work-item-actions"><a class="btn ghost" href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="steps">Manage task</a><a href="#portal-projects" data-portal-page="projects" data-open-project="' + escapeHtml(project.id) + '" data-open-section="messages">Open project messages</a></div>'
        : '';
      var statusControl = '<label class="client-desk-queue-status-control"><span class="client-desk-label">Update status</span><select id="queue-status-' + escapeHtml(step.id) + '" data-action="step-status" data-step="' + escapeHtml(step.id) + '" data-current-status="' + escapeHtml(step.status) + '">' + stepStatuses.map(function (entry) {
        return '<option value="' + entry[0] + '"' + (entry[0] === step.status ? ' selected' : '') + '>' + escapeHtml(entry[1]) + '</option>';
      }).join('') + '</select></label>';
      return '<article class="client-desk-work-item' + dueTone + '" data-status="' + escapeHtml(step.status) + '"><div class="client-desk-work-item-heading"><div><h3>' + escapeHtml(step.title) + '</h3><p>' + escapeHtml(projectLabel) + (project && project.reference ? ' · ' + escapeHtml(project.reference) : '') + '</p></div><span class="client-desk-status" data-status="' + escapeHtml(step.status) + '">' + escapeHtml(stepStatusLabel(step.status)) + '</span></div><div class="client-desk-work-item-meta"><span><strong>Assigned:</strong> ' + escapeHtml(taskQueueAssignee(step)) + '</span><span class="client-desk-task-due' + dueTone + '"><strong>Due:</strong> ' + escapeHtml(dueLabel) + '</span>' + (project && project.next_action ? '<span><strong>Project next step:</strong> ' + escapeHtml(project.next_action) + '</span>' : '') + '</div><div class="client-desk-work-item-footer">' + statusControl + projectLinks + '</div></article>';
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
      var author = 'FixerCtrl';
      if (message.author_id === activeProfile.id) author = activeProfile.role === 'owner' ? 'FixerCtrl' : 'You';
      else if (activeProfile.role === 'freelancer') author = 'Project update';
      else if (activeProfile.role === 'owner') {
        var authorProfile = (relatedData.profiles || []).find(function (profile) { return profile.id === message.author_id; });
        author = authorProfile ? (authorProfile.display_name || authorProfile.email) : 'Customer';
      }
      var own = message.author_id === activeProfile.id;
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
      return separator + '<li class="client-desk-chat-message client-desk-project-chat-message' + (own ? ' is-own' : '') + '" data-project-message="' + escapeHtml(message.id) + '"><span class="client-desk-chat-avatar" aria-hidden="true">' + (own ? escapeHtml(initials(activeProfile)) : 'FC') + '</span><div class="client-desk-chat-bubble"><div class="client-desk-chat-meta"><strong>' + escapeHtml(author) + (message.is_internal ? ' · Private note' : '') + '</strong><time datetime="' + escapeHtml(message.created_at) + '">' + escapeHtml(new Intl.DateTimeFormat('en-ZA', { timeStyle: 'short' }).format(new Date(message.created_at))) + '</time></div>' + (message.body ? '<p>' + escapeHtml(message.body) + '</p>' : '') + attachmentMarkup + renderMessageReactions(message.id) + '</div></li>';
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
      if (profile.role !== 'customer' && profile.role !== 'freelancer') return false;
      if (teamDirectoryState.role !== 'all' && profile.role !== teamDirectoryState.role) return false;
      return !query || ((profile.display_name || '') + ' ' + (profile.email || '') + ' ' + profile.role).toLowerCase().indexOf(query) !== -1;
    }).sort(function (left, right) {
      return (left.role === right.role ? 0 : left.role === 'freelancer' ? -1 : 1)
        || String(left.display_name || left.email).localeCompare(String(right.display_name || right.email));
    });
  }

  function renderTeamDirectoryResults() {
    var profiles = filteredTeamProfiles();
    var pageCount = Math.max(1, Math.ceil(profiles.length / portalListPageSize));
    teamDirectoryState.page = Math.min(Math.max(teamDirectoryState.page, 1), pageCount);
    var start = (teamDirectoryState.page - 1) * portalListPageSize;
    var visible = profiles.slice(start, start + portalListPageSize);
    var forms = visible.map(function (profile) {
      return '<form class="client-desk-account-role" data-action="freelancer-role"><div><strong>' + escapeHtml(profile.display_name || profile.email) + '</strong><span class="client-desk-footnote">' + escapeHtml(profile.email) + '</span></div><label class="client-desk-label" for="role-' + escapeHtml(profile.id) + '">Portal access</label><select id="role-' + escapeHtml(profile.id) + '" name="role"><option value="customer" ' + (profile.role === 'customer' ? 'selected' : '') + '>Client</option><option value="freelancer" ' + (profile.role === 'freelancer' ? 'selected' : '') + '>Staff</option></select><input name="user_id" type="hidden" value="' + escapeHtml(profile.id) + '"><button class="btn ghost" type="submit">Save access</button></form>';
    }).join('');
    if (!forms) forms = '<p class="client-desk-empty">No accounts match this search and filter.</p>';
    var range = profiles.length ? (start + 1) + '-' + Math.min(start + portalListPageSize, profiles.length) : '0';
    return '<div class="client-desk-list-summary" role="status">Showing ' + range + ' of ' + profiles.length + ' matching accounts (' + (relatedData.profiles || []).filter(function (profile) { return profile.role === 'customer' || profile.role === 'freelancer'; }).length + ' total)</div>' + forms + renderListPagination(teamDirectoryState.page, pageCount, 'team-page', 'Team directory');
  }

  function renderFreelancerAccounts() {
    if (activeProfile.role !== 'owner') return '';
    return '<section class="client-desk-card" id="clientDeskTeam" data-portal-section="team"><h3>Staff and Client Access</h3><p class="client-desk-footnote">Search accounts or filter by role. Staff can view only projects assigned to them.</p><p class="client-desk-form-status" data-portal-status aria-live="polite"></p><div class="client-desk-filter-panel client-desk-team-filter"><div class="field"><label class="client-desk-label" for="teamRoleFilter">Account type</label><select id="teamRoleFilter" data-team-filter="role"><option value="all">All accounts</option><option value="freelancer"' + (teamDirectoryState.role === 'freelancer' ? ' selected' : '') + '>Staff only</option><option value="customer"' + (teamDirectoryState.role === 'customer' ? ' selected' : '') + '>Clients only</option></select></div><button class="btn ghost" type="button" data-action="reset-team-filters">Reset filters</button></div><div id="clientDeskTeamResults">' + renderTeamDirectoryResults() + '</div></section>';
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

  async function loadWorkspace() {
    var profileResult = await client.from('client_profiles').select('id,display_name,role').eq('id', activeProfile.id).single();
    if (profileResult.error) throw profileResult.error;
    activeProfile = Object.assign({}, profileResult.data, { email: activeProfile.email });
    if (activeProfile.role === 'deleted') {
      renderPendingDeletion();
      return;
    }
    if (activeProfile.role === 'student') {
      projectCache = [];
      relatedData = {
        checklist: [], messages: [], messageReactions: [], teamMessages: [], teamAttachments: [],
        teamMentions: [], paymentDisputes: [], invoices: [], quotes: [], events: [], files: [],
        profiles: [], providers: [], freelancers: [], teamAssignments: [], stages: [], steps: [],
        announcements: [], automaticAssignmentEnabled: false
      };
      var courseResult = await client.from('courses').select('id,slug,title,subtitle,exam_code,access,is_published').eq('is_published', true).limit(20);
      if (!courseResult.error) relatedData.courses = courseResult.data || [];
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
    relatedData = { checklist: [], messages: [], messageReactions: [], teamMessages: [], teamAttachments: [], teamMentions: [], paymentDisputes: [], invoices: [], quotes: [], events: [], files: [], profiles: [], providers: [], freelancers: [], teamAssignments: [], stages: [], steps: [], announcements: [], automaticAssignmentEnabled: false };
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
      var profiles = await client.from('client_profiles').select('id,email,display_name,role,created_at');
      if (profiles.error) throw profiles.error;
      relatedData.profiles = profiles.data || [];
      relatedData.freelancers = relatedData.profiles.filter(function (profile) { return profile.role === 'freelancer'; });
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
    return '<section class="client-desk-card"><h3>Raise a Payment Query</h3><p class="client-desk-footnote">Record the payment period, reference, amount in question, and details. This logs a query for management; it does not calculate or change pay.</p><form class="client-desk-message-form" data-action="payment-dispute"><div class="client-desk-field-grid"><div class="field"><label class="client-desk-label" for="dispute-period-start">Period start</label><input id="dispute-period-start" name="period_start" type="date" required></div><div class="field"><label class="client-desk-label" for="dispute-period-end">Period end</label><input id="dispute-period-end" name="period_end" type="date" required></div><div class="field"><label class="client-desk-label" for="dispute-reference">Payment reference (optional)</label><input id="dispute-reference" name="payment_reference" maxlength="120"></div><div class="field"><label class="client-desk-label" for="dispute-amount">Amount in question (ZAR, optional)</label><input id="dispute-amount" name="amount" type="number" min="0.01" step="0.01"></div></div><label class="client-desk-label" for="dispute-details">What should management review?</label><textarea id="dispute-details" name="issue_details" maxlength="3000" required></textarea><button class="btn" type="submit">Submit Payment Query</button><p class="client-desk-form-status" data-portal-status aria-live="polite"></p></form></section>';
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
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Your work and records</p><h2>Performance</h2><p class="client-desk-footnote">A factual summary of assigned steps and recorded project activity. Pay is not calculated in this portal yet.</p></div></div><div class="client-desk-summary-strip"><div><span>Open Tasks</span><strong>' + metrics.open.length + '</strong></div><div><span>Completed This Week</span><strong>' + metrics.completedThisWeek + '</strong></div><div><span>On-Time Rate</span><strong>' + (metrics.onTimeRate == null ? 'Not available' : metrics.onTimeRate + '%') + '</strong></div><div><span>Overdue Tasks</span><strong>' + metrics.overdue + '</strong></div></div><section class="client-desk-card"><h3>Your Recorded Activity</h3>' + activityMarkup + '<p class="client-desk-footnote">' + metrics.inReview + ' steps under review / ' + metrics.revisionFeedback + ' active steps with revision feedback.</p></section><section class="client-desk-card"><h3>Payment Queries</h3><p class="client-desk-footnote">' + disputeCount + ' unresolved ' + (disputeCount === 1 ? 'query' : 'queries') + '.</p>' + renderPaymentDisputeForm() + renderPaymentDisputes(false) + '</section>';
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

  function networkModules() {
    return [
      ['Networking Fundamentals', 'OSI/TCP-IP models, protocols, and network roles', 'reading'],
      ['Network Devices and Topologies', 'Routers, switches, firewalls, and physical/logical layouts', 'lab'],
      ['Cabling and Infrastructure', 'Copper, fiber, connectors, and structured cabling', 'video'],
      ['IP Addressing and Subnetting', 'IPv4, IPv6, CIDR, addressing, and subnet calculations', 'lab'],
      ['Ports and Protocols', 'Common TCP/UDP ports, DNS, DHCP, SMTP, SSH, and HTTP', 'flashcards'],
      ['Wireless Networking', 'Wi-Fi standards, security, access points, and roaming', 'lab'],
      ['Network Security', 'Segmentation, authentication, encryption, and common attacks', 'reading'],
      ['Operations and Monitoring', 'Logs, SNMP, syslog, baselines, backups, and alerting', 'lab'],
      ['Troubleshooting Methodology', 'Identify, test, isolate, implement, verify, and document', 'lab'],
      ['Cloud and Virtualization', 'Virtual networks, SDN, cloud connectivity, and containers', 'reading'],
      ['Exam Readiness', 'Timed mock exams, weak-domain review, and exam strategy', 'quiz']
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

  function renderStudentExplainer() {
    return renderProtocolExplorer();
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
    var routerServer = ['client-router', 'router-server'];
    var serverClient = ['router-server', 'client-router'];
    return [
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
          explorerEvent(1, 'Resolver asks a root server', 'If the answer is not cached, the recursive resolver begins iteration by asking a root server where to find the .com servers.', explorerPacket('0.014s', '8.8.8.8', '198.41.0.4', 'DNS / UDP', 'Root referral for .com name servers', '94 B', 'dns', 'internet', ['router-dns', 'router-internet'])),
          explorerEvent(2, 'Resolver asks the .com server', 'The TLD server refers the resolver to the authoritative name server for example.com.', explorerPacket('0.028s', '8.8.8.8', '192.5.6.30', 'DNS / UDP', 'TLD referral for example.com', '118 B', 'dns', 'internet', ['router-dns', 'router-internet'])),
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
        id: 'arp', name: 'ARP', fullName: 'Address Resolution Protocol', category: 'core', layer: 2,
        summary: 'See how IPv4 hosts discover a neighbor’s MAC address on the local link.',
        steps: [['Check neighbor table', 'Look for a cached MAC address'], ['Broadcast request', 'Ask who owns the local IP'], ['Unicast reply', 'Learn the neighbor MAC']],
        events: [
          explorerEvent(0, 'Host checks its ARP cache', 'The client needs the gateway MAC address to send a frame off-subnet. It checks its neighbor table before broadcasting.', null),
          explorerEvent(1, 'ARP request is broadcast', 'The client broadcasts “Who has 192.168.1.1?” Ethernet switches flood the request within the broadcast domain.', explorerPacket('0.000s', '192.168.1.10', '192.168.1.1', 'ARP', 'Who has 192.168.1.1? Tell 192.168.1.10', '60 B', 'client', 'router', clientRouter)),
          explorerEvent(2, 'Gateway sends its MAC address', 'The device that owns 192.168.1.1 replies with its MAC address. The client caches the mapping for later frames.', explorerPacket('0.003s', '192.168.1.1', '192.168.1.10', 'ARP', '192.168.1.1 is at 02:00:5e:10:00:01', '60 B', 'router', 'client', clientRouter))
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
      }
    ];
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
        && (!query || (lesson.name + ' ' + lesson.fullName + ' ' + lesson.summary).toLowerCase().indexOf(query) !== -1);
    });
  }

  function renderExplorerProtocolList() {
    var lessons = explorerFilteredLessons();
    if (!lessons.length) return '<p class="client-desk-explorer-empty">No protocols match this filter.</p>';
    return lessons.map(function (lesson) {
      var selected = lesson.id === studentCourseState.explorerProtocol;
      return '<button type="button" class="client-desk-explorer-protocol' + (selected ? ' is-selected' : '') + '" data-action="explorer-protocol" data-explorer-protocol="' + lesson.id + '" aria-pressed="' + selected + '"><span class="client-desk-explorer-protocol-dot is-' + lesson.category + '"></span><span><strong>' + escapeHtml(lesson.name) + '</strong><small>' + escapeHtml(lesson.fullName) + '</small></span><span class="client-desk-explorer-chevron" aria-hidden="true">›</span></button>';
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

  function renderExplorerNetworkMap(lesson, currentEvent) {
    var packetInfo = explorerPacketAt(lesson, currentEvent.index);
    var packet = packetInfo && packetInfo.packet;
    var route = packet ? packet.route : [];
    var activeNodes = packet ? [packet.from, packet.to] : [];
    var nodes = [
      ['client', 'Client', '192.168.1.10', 'PC'],
      ['router', 'Router', '192.168.1.1', 'GW'],
      ['dns', 'DNS Resolver', '8.8.8.8', 'DNS'],
      ['server', 'Web Server', '203.0.113.10', 'SRV'],
      ['internet', 'Internet', 'External network', 'NET']
    ];
    var links = [
      ['client-router', 'M 110 350 L 390 240'],
      ['router-dns', 'M 390 240 L 680 125'],
      ['dns-server', 'M 680 125 L 860 155'],
      ['router-server', 'M 390 240 L 860 155'],
      ['router-internet', 'M 390 240 L 720 360'],
      ['internet-server', 'M 720 360 L 860 155']
    ];
    var linkMarkup = links.map(function (link) {
      return '<path class="client-desk-explorer-link' + (route.indexOf(link[0]) !== -1 ? ' is-active' : '') + '" data-route-link="' + link[0] + '" d="' + link[1] + '"></path>';
    }).join('');
    var nodeMarkup = nodes.map(function (node) {
      var position = explorerNodePosition(node[0]);
      return '<div class="client-desk-explorer-device is-' + node[0] + (activeNodes.indexOf(node[0]) !== -1 ? ' is-active' : '') + '" style="left:' + position[0] + '%;top:' + position[1] + '%"><span class="client-desk-explorer-device-icon">' + escapeHtml(node[3]) + '</span><strong>' + escapeHtml(node[1]) + '</strong><small>' + escapeHtml(node[2]) + '</small></div>';
    }).join('');
    var marker = '';
    if (packet) {
      var fromPosition = explorerNodePosition(packet.from);
      var toPosition = explorerNodePosition(packet.to);
      marker = '<span class="client-desk-explorer-packet" style="--packet-from-x:' + fromPosition[0] + '%;--packet-from-y:' + fromPosition[1] + '%;--packet-to-x:' + toPosition[0] + '%;--packet-to-y:' + toPosition[1] + '%" aria-hidden="true">' + escapeHtml(packet.protocol.split(' / ')[0]) + '</span>';
    }
    return '<div class="client-desk-explorer-map" role="img" aria-label="Conceptual network map for ' + escapeHtml(lesson.name) + '">' +
      '<svg viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true"><path class="client-desk-explorer-link client-desk-explorer-link-base" d="M 110 350 L 390 240 L 680 125 L 860 155"></path>' + linkMarkup + '</svg>' +
      '<div class="client-desk-explorer-map-label">NETWORK VIEW · CONCEPTUAL TRAFFIC</div>' + nodeMarkup + marker +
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
    var rows = lesson.events.map(function (event, index) {
      if (index > currentEvent.index || !event.packet) return '';
      var packet = event.packet;
      var packetNumber = lesson.events.slice(0, index + 1).filter(function (item) { return Boolean(item.packet); }).length;
      var isSelected = activePacket && activePacket.index === index;
      return '<tr class="' + (isSelected ? 'is-selected' : '') + '"><td><button type="button" data-action="explorer-event" data-explorer-event="' + index + '" aria-label="Show packet ' + packetNumber + '">' + packetNumber + '</button></td><td>' + escapeHtml(packet.time) + '</td><td>' + escapeHtml(packet.source) + '</td><td>' + escapeHtml(packet.destination) + '</td><td><span class="client-desk-explorer-packet-type is-' + packet.protocol.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '">' + escapeHtml(packet.protocol) + '</span></td><td>' + escapeHtml(packet.info) + '</td><td>' + escapeHtml(packet.size) + '</td></tr>';
    }).join('');
    return '<section class="client-desk-explorer-flow" aria-labelledby="explorer-flow-title"><div class="client-desk-explorer-flow-head"><div><h3 id="explorer-flow-title">Packet flow</h3><p>Packets shown up to the selected event · ' + lesson.events.slice(0, currentEvent.index + 1).filter(function (event) { return Boolean(event.packet); }).length + ' captured</p></div><div class="client-desk-explorer-flow-legend"><span>DNS</span><span>TCP</span><span>Request</span><span>Response</span></div></div>' +
      '<div class="client-desk-explorer-table-wrap"><table><thead><tr><th>No.</th><th>Time</th><th>Source</th><th>Destination</th><th>Protocol</th><th>Info</th><th>Size</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="client-desk-explorer-no-packets">No packets yet. Advance the lesson to watch the exchange.</td></tr>') + '</tbody></table></div></section>';
  }

  function renderProtocolExplorer() {
    var lessons = protocolExplorerLessons();
    var lesson = explorerLessonById(studentCourseState.explorerProtocol);
    var currentEvent = explorerCurrentEvent(lesson);
    var event = currentEvent.event;
    var categories = [['all', 'All'], ['core', 'Core'], ['application', 'Application'], ['security', 'Security']];
    var categoryMarkup = categories.map(function (category) {
      return '<button type="button" class="client-desk-explorer-filter' + (studentCourseState.explorerCategory === category[0] ? ' is-active' : '') + '" data-action="explorer-category" data-explorer-category="' + category[0] + '" aria-pressed="' + (studentCourseState.explorerCategory === category[0]) + '">' + category[1] + '</button>';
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
    return '<section class="client-desk-protocol-explorer" aria-labelledby="protocol-explorer-title">' +
      '<header class="client-desk-explorer-header"><div class="client-desk-explorer-brand"><span class="client-desk-explorer-brand-mark" aria-hidden="true">FC</span><div><p>FIXERCTRL · STUDENT LAB</p><h2 id="protocol-explorer-title">Network Explorer</h2></div></div><div class="client-desk-explorer-osi"><span>OSI LAYER</span>' + layerMarkup + '</div><div class="client-desk-explorer-search"><label for="explorerProtocolSearch">Search protocols</label><input id="explorerProtocolSearch" type="search" data-explorer-search placeholder="Search protocol or concept" value="' + escapeHtml(studentCourseState.explorerSearch) + '"></div></header>' +
      '<div class="client-desk-explorer-layout"><aside class="client-desk-explorer-sidebar"><div class="client-desk-explorer-sidebar-title"><h3>Internet protocols</h3><span data-explorer-count>' + explorerFilteredLessons().length + '</span></div><div class="client-desk-explorer-filters" role="group" aria-label="Filter protocol category">' + categoryMarkup + '</div><nav class="client-desk-explorer-protocol-list" data-explorer-protocol-list aria-label="Protocols">' + renderExplorerProtocolList() + '</nav><div class="client-desk-explorer-current-protocol"><p>' + escapeHtml(lesson.name) + ' · LAYER ' + lesson.layer + '</p><h4>' + escapeHtml(lesson.fullName) + '</h4><div class="client-desk-explorer-steps">' + stepList + '</div></div></aside>' +
      '<main class="client-desk-explorer-main"><div class="client-desk-explorer-canvas-toolbar"><div><strong>' + escapeHtml(lesson.name) + '</strong><span>' + escapeHtml(lesson.summary) + '</span></div><div class="client-desk-explorer-view-toggle" role="group" aria-label="Visualization mode">' + viewButtons + '</div></div>' +
      '<div class="client-desk-explorer-stage">' + stage + '</div>' +
      '<div class="client-desk-explorer-controls"><label>Speed<select data-action="explorer-speed" aria-label="Playback speed"><option value="0.5" ' + (studentCourseState.explorerSpeed === 0.5 ? 'selected' : '') + '>0.5×</option><option value="1" ' + (studentCourseState.explorerSpeed === 1 ? 'selected' : '') + '>1×</option><option value="1.5" ' + (studentCourseState.explorerSpeed === 1.5 ? 'selected' : '') + '>1.5×</option><option value="2" ' + (studentCourseState.explorerSpeed === 2 ? 'selected' : '') + '>2×</option></select></label><button type="button" class="btn ghost" data-action="explorer-prev" ' + (currentEvent.index === 0 ? 'disabled' : '') + '>← Back</button><button type="button" class="btn" data-action="explorer-play" aria-pressed="' + studentCourseState.explorerPlaying + '">' + playLabel + '</button><button type="button" class="btn ghost" data-action="explorer-next" ' + (currentEvent.index === lesson.events.length - 1 ? 'disabled' : '') + '>Step →</button><button type="button" class="btn ghost" data-action="explorer-reset">Reset</button><span class="client-desk-explorer-event-count">Event ' + (currentEvent.index + 1) + ' / ' + lesson.events.length + '</span></div>' +
      renderExplorerPacketFlow(lesson, currentEvent) + '</main>' + renderExplorerStepDetails(lesson, currentEvent) + '</div></section>';
  }

  function studentProgressKey() {
    return 'fixerctrl.student-progress.' + (activeProfile ? activeProfile.id : 'guest');
  }

  function studentCompletedModules() {
    try {
      return JSON.parse(localStorage.getItem(studentProgressKey()) || '[]');
    } catch (error) {
      return [];
    }
  }

  function saveStudentCompletedModules(completed) {
    localStorage.setItem(studentProgressKey(), JSON.stringify(completed));
  }

  function renderStudentDashboard() {
    var completed = studentCompletedModules();
    var percent = Math.round(completed.length / networkModules().length * 100);
    var modules = networkModules();
    var nextIndex = modules.findIndex(function (module, index) { return completed.indexOf(index) === -1; });
    var next = nextIndex >= 0 ? modules[nextIndex] : modules[modules.length - 1];
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Free launch access</p><h2>CompTIA Network+ N10-009</h2><p class="client-desk-footnote">Exam preparation for networking fundamentals, infrastructure, operations, security, and troubleshooting.</p></div><a class="btn" href="#portal-course" data-portal-page="course">Continue course</a></div>' +
      '<section class="client-desk-summary-strip" aria-label="Study summary"><article><span>Progress</span><strong>' + percent + '%</strong></article><article><span>Modules completed</span><strong>' + completed.length + '/' + modules.length + '</strong></article><article><span>Exam mode</span><strong>Free</strong></article></section>' +
      renderStudentExplainer() +
      '<section class="client-desk-card"><h3>Continue studying</h3><p><strong>' + escapeHtml(next[0]) + '</strong></p><p class="client-desk-footnote">' + escapeHtml(next[1]) + '</p><a class="btn ghost" href="#portal-course" data-portal-page="course">Open learning area</a></section>' +
      '<section class="client-desk-card"><h3>This week’s recommended plan</h3><ol><li>Complete IP addressing and subnetting practice</li><li>Review common ports and protocols</li><li>Take the 12-question scenario knowledge check</li><li>Revisit every incorrect answer and document the reason</li></ol></section>';
  }

  function renderStudentCourse() {
    var modules = networkModules();
    var completed = studentCompletedModules();
    var cards = modules.map(function (module, index) {
      var done = completed.indexOf(index) !== -1;
      return '<article class="client-desk-card"><div class="client-desk-service-card-heading"><div><p class="client-desk-kicker">Module ' + (index + 1) + ' / ' + module[2] + '</p><h3>' + escapeHtml(module[0]) + '</h3><p>' + escapeHtml(module[1]) + '</p></div><strong>' + (done ? 'Completed' : 'Not started') + '</strong></div><button class="btn ' + (done ? 'ghost' : '') + '" type="button" data-action="toggle-module" data-module-index="' + index + '">' + (done ? 'Mark incomplete' : 'Mark complete') + '</button></article>';
    }).join('');
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">CompTIA Network+ N10-009</p><h2>Learning Course</h2><p class="client-desk-footnote">Explore a protocol visually, follow each event, then continue with the topic modules.</p></div></div>' + renderStudentExplainer() + '<div class="client-desk-service-grid">' + cards + '</div>';
  }

  function networkPracticeQuestions() {
    return [
      ['A workstation can reach devices on its LAN but not remote networks. Which setting should you check first?', ['Default gateway', 'DNS suffix', 'Screen resolution', 'Loopback address'], 0, 'The default gateway forwards traffic to other IP networks.'],
      ['Which device forwards traffic between IP subnets?', ['Hub', 'Layer 2 switch', 'Router', 'Repeater'], 2, 'Routers make forwarding decisions using Layer 3 addresses and routing information.'],
      ['A user enters a hostname and receives the wrong IP address. Which service is the most likely cause?', ['DHCP', 'DNS', 'NTP', 'SNMP'], 1, 'DNS resolves hostnames to records such as IPv4 A and IPv6 AAAA addresses.'],
      ['How many usable host addresses are in a typical IPv4 /27 subnet?', ['14', '30', '32', '62'], 1, 'A /27 leaves 5 host bits: 2^5 addresses, minus network and broadcast, gives 30 usable hosts.'],
      ['Which protocol automatically leases IP configuration to clients?', ['DHCP', 'DNS', 'SSH', 'LDAP'], 0, 'DHCP provides settings such as an address, mask, gateway, and DNS servers.'],
      ['Which Wi-Fi security option is the strongest choice here for a modern personal network?', ['WEP', 'WPA (TKIP)', 'WPA2/WPA3 with AES', 'Open authentication'], 2, 'Use modern WPA2 or WPA3 with AES; WEP and TKIP are obsolete and open networks lack link encryption.'],
      ['A technician needs encrypted command-line administration of a network device. Which protocol should be used?', ['Telnet', 'FTP', 'SSH', 'TFTP'], 2, 'SSH encrypts remote terminal sessions; Telnet sends data without encryption.'],
      ['Which cable type is least susceptible to electromagnetic interference over long distances?', ['Unshielded copper', 'Multimode fiber', 'Single-mode fiber', 'Coaxial patch cable'], 2, 'Single-mode fiber carries light over long distances and is immune to electromagnetic interference.'],
      ['Users report intermittent slowness. Which measurement helps establish normal network behavior for comparison?', ['Baseline', 'VLAN ID', 'Default route', 'MTU only'], 0, 'A performance baseline records normal behavior so changes and anomalies can be identified.'],
      ['A host has an APIPA address beginning with 169.254. Which service should you investigate?', ['DHCP', 'NTP', 'SMTP', 'SNMP'], 0, 'An IPv4 link-local/APIPA address commonly indicates the host did not receive a DHCP lease.'],
      ['Which command-line tool is best suited to test basic reachability and round-trip time?', ['ping', 'net use', 'format', 'nslookup'], 0, 'Ping uses ICMP echo messages to test reachability and report round-trip time when permitted.'],
      ['After implementing a network fix, what should the technician do next?', ['Close the ticket immediately', 'Verify full functionality and document the result', 'Change unrelated settings', 'Skip the user confirmation'], 1, 'Troubleshooting concludes with verification, user confirmation where appropriate, and documentation.']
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
        ? '<p class="client-desk-footnote">' + escapeHtml(question[3]) + '</p>'
        : '';
      return '<article class="client-desk-card"><h3>' + (index + 1) + '. ' + escapeHtml(question[0]) + '</h3>' + options + explanation + '</article>';
    }).join('');
    var score = 0;
    if (studentCourseState.quizSubmitted) {
      questions.forEach(function (question, index) { if (studentCourseState.quizAnswers[index] === question[2]) score++; });
    }
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Practice tools</p><h2>Knowledge Check</h2><p class="client-desk-footnote">Answer 12 scenario questions across networking, implementation, operations, security, and troubleshooting. Review each explanation after submitting.</p></div></div>' +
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
      ['143', 'IMAP', 'TCP', 'Mail access and synchronization'],
      ['161/162', 'SNMP', 'UDP', 'Queries / traps and notifications'],
      ['179', 'BGP', 'TCP', 'Routing between autonomous systems'],
      ['389', 'LDAP', 'TCP/UDP', 'Directory access'],
      ['443', 'HTTPS', 'TCP', 'Encrypted web traffic'],
      ['445', 'SMB', 'TCP', 'Windows file and printer sharing'],
      ['514', 'Syslog', 'UDP (common)', 'Log message delivery; implementations may support TCP/TLS'],
      ['587', 'SMTP submission', 'TCP', 'Client mail submission'],
      ['636', 'LDAPS', 'TCP', 'LDAP over TLS'],
      ['993/995', 'IMAPS / POP3S', 'TCP', 'Encrypted mail access / retrieval'],
      ['1812/1813', 'RADIUS', 'UDP', 'Authentication / accounting'],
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
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Quick reference</p><h2>Study Resources</h2><p class="client-desk-footnote">Practical notes for ports, protocols, troubleshooting, and subnetting.</p></div></div>' +
      '<section class="client-desk-card"><h3>Exam blueprint</h3><p class="client-desk-footnote">Use these domain weights to balance revision; always compare with the current official exam objectives.</p>' + renderStudyTable(['Domain', 'Approx. weight', 'What to review'], examDomains) + '</section>' +
      '<section class="client-desk-card"><h3>Ports and protocols</h3><p class="client-desk-footnote">Memorize the service, transport, and why a technician would encounter each port.</p>' + renderStudyTable(['Port', 'Service', 'Transport', 'Purpose / exam note'], ports) + '</section>' +
      '<section class="client-desk-card"><h3>Wireless standards</h3>' + renderStudyTable(['Standard', 'Band', 'Performance', 'Key idea'], wireless) + '</section>' +
      '<section class="client-desk-card"><h3>Cabling and media</h3>' + renderStudyTable(['Media', 'Connector / type', 'Practical use'], media) + '</section>' +
      '<section class="client-desk-card"><h3>Field tools</h3><p class="client-desk-footnote">Choose the least disruptive tool that can confirm or isolate the fault.</p>' + renderStudyTable(['Tool', 'Use'], tools) + '</section>' +
      '<section class="client-desk-card"><h3>Troubleshooting workflow</h3><ol><li><strong>Identify</strong> the problem: gather symptoms, affected users, and recent changes.</li><li><strong>Establish a theory</strong> of probable cause, starting with the simplest likely cause.</li><li><strong>Test the theory</strong>; if it is wrong, make a new theory or escalate.</li><li><strong>Plan</strong> the fix, assess impact, and obtain approval when needed.</li><li><strong>Implement</strong> the solution or escalate with evidence.</li><li><strong>Verify</strong> full functionality and apply preventive measures where appropriate.</li><li><strong>Document</strong> findings, actions, outcomes, and lessons learned.</li></ol></section>' +
      '<section class="client-desk-card"><h3>Core concepts</h3><div class="client-desk-service-grid">' + flashcards.map(function (card) {
        return '<details class="client-desk-card"><summary><strong>' + escapeHtml(card[0]) + '</strong></summary><p>' + escapeHtml(card[1]) + '</p></details>';
      }).join('') + '</div></section>' +
      '<p class="client-desk-footnote">Study aid only; this portal is not affiliated with or endorsed by CompTIA. Confirm objectives and exam details with the official source.</p>';
  }

  function renderStudentProgress() {
    var completed = studentCompletedModules();
    var modules = networkModules();
    var percent = Math.round(completed.length / modules.length * 100);
    return '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Readiness dashboard</p><h2>Study Progress</h2><p class="client-desk-footnote">Track completed modules and identify areas to review.</p></div></div>' +
      '<section class="client-desk-card"><h3>' + percent + '% course complete</h3><div class="client-desk-progress-track" aria-label="' + percent + ' percent complete"><span style="width:' + percent + '%"></span></div></section>' +
      '<section class="client-desk-card"><h3>Domain checklist</h3>' + modules.map(function (module, index) {
        return '<label class="client-desk-checkline"><input type="checkbox" data-action="toggle-module" data-module-index="' + index + '" ' + (completed.indexOf(index) !== -1 ? 'checked' : '') + '> ' + escapeHtml(module[0]) + '</label>';
      }).join('') + '</section>';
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
    else if (student && currentPortalPage === 'practice') pageContent = renderPractice();
    else if (student && currentPortalPage === 'resources') pageContent = renderResources();
    else if (student && currentPortalPage === 'progress') pageContent = renderStudentProgress();
    else if (student && currentPortalPage === 'profile') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Student account</p><h2>Profile</h2><p class="client-desk-footnote">' + escapeHtml(activeProfile.display_name || activeProfile.email) + ' / ' + escapeHtml(activeProfile.email) + '</p></div></div><section class="client-desk-card"><h3>Free Student Access</h3><p>Your CompTIA Network+ practice environment is free during the launch period.</p><p class="client-desk-footnote">Exam fees and official CompTIA vouchers are not included and must be purchased separately.</p></section>';
    if (currentPortalPage === 'tasks' && owner) pageContent = renderOwnerTaskQueue();
    else if (currentPortalPage === 'projects' || currentPortalPage === 'tasks') pageContent = projectPageContent;
    else if (currentPortalPage === 'services' && activeProfile.role === 'customer') pageContent = renderServiceStore();
    else if (currentPortalPage === 'communication') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Staff workspace</p><h2>Team Communication</h2><p class="client-desk-footnote">Coordinate work in the group channel or continue a private conversation with a colleague.</p></div></div>' + renderTeamCommunication();
    else if (currentPortalPage === 'calendar') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Delivery schedule</p><h2>Calendar</h2><p class="client-desk-footnote">Due dates from scheduled project steps, in one place.</p></div></div>' + renderCalendar();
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
    else if (currentPortalPage === 'documents') pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Shared files</p><h2>Documents</h2><p class="client-desk-footnote">Files shared on your projects.</p></div></div>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderFiles(project) + '</article>'; }).join('') || '<p class="client-desk-empty">No project documents are available yet.</p>';
    else if (currentPortalPage === 'messages' && !owner && !freelancer) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Project conversations</p><h2>Messages</h2><p class="client-desk-footnote">Messages are kept with the project they relate to.</p></div></div>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderMessages(project) + '</article>'; }).join('') || '<p class="client-desk-empty">Project messages will appear here when available.</p>';
    else if (currentPortalPage === 'billing' && !owner && !freelancer) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Payment clarity</p><h2>Invoices &amp; Payments</h2><p class="client-desk-footnote">Review approved quotes, payment dates, and invoice status.</p></div></div>' + projectCache.map(function (project) { return '<article class="client-desk-card"><h3>' + escapeHtml(project.title) + '</h3>' + renderQuotes(project) + renderInvoices(project) + '</article>'; }).join('') || '<p class="client-desk-empty">Quotes and invoices will appear here.</p>';
    else if (currentPortalPage === 'profile' && !student) pageContent = '<div class="client-desk-page-heading"><div><p class="client-desk-kicker">Account</p><h2>Profile</h2><p class="client-desk-footnote">' + escapeHtml(activeProfile.display_name || activeProfile.email) + ' / ' + escapeHtml(activeProfile.email) + '</p></div></div>' + renderDashboardCustomization() + roleGuidance + clientTools;
    var content = '<div id="clientDeskHome" class="client-desk-workspace"><div class="client-desk-main">' + pageContent + '</div></div>';
    renderShell(content, activeProfile);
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

  async function submitFreelancerRole(form) {
    if (activeProfile.role !== 'owner') throw new Error('Management access is required.');
    var data = new FormData(form);
    var result = await client.rpc('owner_set_freelancer_role', {
      p_user_id: data.get('user_id'),
      p_role: data.get('role')
    });
    if (result.error) throw result.error;
    await loadWorkspace();
    setStatus('Account access saved.', false);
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
      if (['explorer-protocol', 'explorer-category', 'explorer-layer', 'explorer-step', 'explorer-event', 'explorer-mode', 'explorer-prev', 'explorer-next', 'explorer-play', 'explorer-reset'].indexOf(action) !== -1) {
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
      } else if (action === 'toggle-module') {
        if (activeProfile.role !== 'student') throw new Error('Student access is required.');
        var moduleIndex = Number(target.dataset.moduleIndex);
        var completed = studentCompletedModules();
        var existing = completed.indexOf(moduleIndex);
        if (existing === -1) completed.push(moduleIndex);
        else completed.splice(existing, 1);
        saveStudentCompletedModules(completed);
        renderDashboard();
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
      } else if (action === 'calendar-prev' || action === 'calendar-next') {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + (action === 'calendar-prev' ? -1 : 1), 1);
        renderDashboard();
      } else if (action === 'signout') {
        await client.auth.signOut();
        activeProfile = null;
        serviceCart = [];
        notificationStorageKey = '';
        renderSignIn();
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
      } else if (action === 'close-mobile-more') {
        var mobileMore = target.closest('.client-desk-mobile-more');
        if (mobileMore) mobileMore.open = false;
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
    portalRoot.querySelectorAll('.client-desk-mobile-more[open]').forEach(function (menu) { menu.open = false; });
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
    portalRoot.querySelectorAll('.client-desk-mobile-more[open]').forEach(function (menu) { menu.open = false; });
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
      var search = portalRoot && portalRoot.querySelector('[data-portal-search]');
      if (search) search.focus();
    } else if (event.key === 'Escape' && portalRoot) {
      var panel = portalRoot.querySelector('[data-notification-panel]');
      var button = portalRoot.querySelector('[data-action="notifications"]');
      if (panel) panel.hidden = true;
      if (button) button.setAttribute('aria-expanded', 'false');
      var notificationWrap = portalRoot.querySelector('.client-desk-notification-wrap');
      if (notificationWrap) notificationWrap.classList.remove('is-open');
      portalRoot.querySelectorAll('.client-desk-user-menu, .client-desk-mobile-more').forEach(function (menu) { menu.open = false; });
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
    portalRoot.querySelectorAll('.client-desk-user-menu[open], .client-desk-mobile-more[open]').forEach(function (menu) {
      if (!menu.contains(event.target)) menu.open = false;
    });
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
            ? 'Student account created. Your learning workspace is ready.'
            : 'Client account created. Your portal is ready.', false, form);
        } else {
          form.reset();
          setStatus('Account request received. Check your email to confirm your address, then sign in.', false, form);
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
      else if (action === 'checklist-add') await submitChecklistItem(form);
      else if (action === 'payment-settings') await submitPaymentSettings(form);
      else if (action === 'freelancer-role') await submitFreelancerRole(form);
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
    loadPortalPreferences(activeProfile.id);
    try {
      await loadWorkspace();
      subscribeProgressUpdates();
    } catch (error) {
      renderShell('<div class="client-desk-notice"><div><strong>Workspace could not load</strong><p>' + escapeHtml(error.message || 'Please refresh and try again.') + '</p></div></div>', activeProfile);
    }
  }

  window.initClientDesk = function () {
    portalRoot = document.getElementById('clientDeskApp');
    if (!portalRoot) return;
    if (client) {
      client.auth.getSession().then(function (response) {
        if (response.error) showSetupRequired(response.error.message);
        else onSession(response.data.session);
      });
      return;
    }
    var config = window.FIXERCTRL_PORTAL_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      showSetupRequired('The secure sign-in service has not been configured yet.');
      return;
    }
    loadSupabase(function () {
      if (!window.supabase || !window.supabase.createClient) {
        showSetupRequired('The authentication library did not initialize.');
        return;
      }
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      client.auth.onAuthStateChange(function (_event, session) { window.setTimeout(function () { onSession(session); }, 0); });
      client.auth.getSession().then(function (response) {
        if (response.error) showSetupRequired(response.error.message);
        else onSession(response.data.session);
      });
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
      '<div class="site-welcome-frame">' +
        '<div class="site-welcome-topline"><span>FIXERCTRL / ARRIVAL 001</span><button class="site-welcome-close" type="button" data-welcome-close aria-label="Close welcome">×</button></div>' +
        '<div class="site-welcome-content">' +
          '<p class="site-welcome-kicker">A practical place to start</p>' +
          '<h2 id="siteWelcomeTitle">Welcome to FixerCtrl</h2>' +
          '<p id="siteWelcomeDescription" class="site-welcome-description">Friendly IT support, web solutions, and practical security for individuals and small businesses.</p>' +
          '<div class="site-welcome-actions"><a class="site-welcome-action site-welcome-action-primary" href="#/" data-welcome-close-link>Skip to site <span aria-hidden="true">→</span></a></div>' +
          '<p class="site-welcome-prompt"><span aria-hidden="true">01</span> Optional: choose a theme</p>' +
          '<div class="site-welcome-themes" role="group" aria-label="Choose a site theme">' +
            '<button class="site-welcome-theme" type="button" data-welcome-theme="dark" aria-pressed="false"><span class="site-welcome-swatch site-welcome-swatch-dark" aria-hidden="true"></span><strong>Dark mode</strong></button>' +
            '<button class="site-welcome-theme" type="button" data-welcome-theme="light" aria-pressed="false"><span class="site-welcome-swatch site-welcome-swatch-light" aria-hidden="true"></span><strong>Light mode</strong></button>' +
          '</div>' +
          '<p class="site-welcome-prompt"><span aria-hidden="true">02</span> Popular pages</p>' +
          '<nav class="site-welcome-choices" aria-label="Popular pages"><a class="site-welcome-action site-welcome-action-secondary" href="#/freelancer" data-welcome-close-link>Services</a><a class="site-welcome-action site-welcome-action-secondary" href="#/projects" data-welcome-close-link>Projects</a><a class="site-welcome-action site-welcome-action-secondary" href="#/client-desk" data-welcome-close-link>Client &amp; Staff Portal</a><a class="site-welcome-action site-welcome-action-secondary" href="#/blog" data-welcome-close-link>Blog</a><a class="site-welcome-action site-welcome-action-secondary" href="#/podcast" data-welcome-close-link>Podcast</a><a class="site-welcome-action site-welcome-action-secondary" href="#/contact" data-welcome-close-link>Contact</a></nav>' +
          '<p class="site-welcome-footnote">Choose a theme if you like, then explore without signing in. <a href="#/terms" data-welcome-close-link>Privacy briefing</a></p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(dialog);

    function closeWelcome() {
      dismissedThisVisit = true;
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      else dialog.removeAttribute('open');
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
      else dialog.setAttribute('open', '');
    }

    dialog.querySelectorAll('[data-welcome-theme]').forEach(function (button) {
      button.addEventListener('click', function () {
        window.dispatchEvent(new CustomEvent('fixerctrl:themechange', { detail: button.dataset.welcomeTheme }));
        syncThemeChoices();
      });
    });
    dialog.querySelectorAll('[data-welcome-close]').forEach(function (button) {
      button.addEventListener('click', closeWelcome);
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
