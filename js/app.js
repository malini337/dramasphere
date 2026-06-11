// DramaSphere — Main App
// Admin: Malini S / maliniverse

var API = 'https://dramasphere-backend.onrender.com/api';
var SOCKET_URL = 'https://dramasphere-backend.onrender.com';
var socket = null;

var ADMIN_EMAIL = 'malinisekar474@gmail.com';
var ADMIN_USERNAME = 'maliniverse';

var POPULAR_HASHTAGS = [
  'HiddenLove','QueenOfTears','MyDemon','WhenIFlyTowardsYou',
  'FirstFrost','NirvanaInFire','SuspiciousPartner','BusinessProposal',
  'CrashLandingOnYou','ItsOkayToNotBeOkay','OurBlueMoment','LoveNextDoor',
  'MeteorGarden','DemonSlayer','Squidgame','AllOfUsAreDead',
  'KDrama','CDrama','JDrama','BLDrama','Anime','ThaiDrama',
  'DramaReview','MustWatch','Spoiler','OTP','SecondLead',
  'OST','FinalEpisode','BingeWorthy','HiddenGem','RomCom'
];

var EMOJIS = [
  '😍','🥹','💕','❤️','🔥','✨','😭','🌸','💯','👏',
  '😂','🤣','😊','🥰','😘','💖','💗','💓','💞','🎭',
  '🎬','⭐','🌟','💫','🎉','🎊','👑','🙌','💪','😱',
  '😮','🤩','😎','🥺','😢','😤','😡','🤔','💭','📺',
  '🎵','🎶','🌺','🌹','🌼','🦋','☁️','🌈','💎','🪄',
  '🫶','🤗','😪','😴','🙄','😏','😋','🤭','🫠','💀',
  '👀','🫣','🤯','🥳','🎀','🧸','🍜','🍵','☕','🧋'
];

var state = {
  currentUser: null,
  token: null,
  posts: [],
  notifications: [],
  unreadCount: 0,
  currentPage: 'feed',
  feedTab: 'foryou',
  selectedMedia: null,
  selectedMediaType: null,
  rating: 0,
  spoiler: false,
  isDemoMode: false,
  currentEmojiTarget: null,
};

// Boot
document.addEventListener('DOMContentLoaded', function() {
  var saved = localStorage.getItem('ds_user');
  var token = localStorage.getItem('ds_token');
  if (saved && token) {
    try {
      state.currentUser = JSON.parse(saved);
      state.token = token;
      if (token === 'demo') { state.isDemoMode = true; enableDemoMode(true); return; }
      fetch(API + '/health', { signal: AbortSignal.timeout(3000) })
        .then(function() { bootApp(); })
        .catch(function() {
          localStorage.removeItem('ds_user'); localStorage.removeItem('ds_token');
          state.currentUser = null; state.token = null;
          showLoginScreen();
        });
    } catch(e) { showLoginScreen(); }
  } else {
    showLoginScreen();
  }
});

function showLoginScreen() {
  var o = document.getElementById('modal-overlay');
  o.classList.remove('hidden'); o.style.display = 'flex';
  document.getElementById('login-modal').classList.remove('hidden');
  document.getElementById('register-modal').classList.add('hidden');
}

function bootApp() {
  var o = document.getElementById('modal-overlay');
  o.classList.add('hidden'); o.style.display = 'none';
  document.getElementById('app-shell').style.display = 'grid';
  updateSidebarUser();
  setupAdminNav();
  connectSocket();
  loadPosts();
  loadSuggestedUsers();
  loadTrendingPanel();
  loadNotificationsCount();
  navigateTo('feed');
}

// Socket
function connectSocket() {
  if (typeof io === 'undefined') return;
  try {
    socket = io(SOCKET_URL, { transports: ['polling'] });
    socket.on('connect', function() {
      if (state.currentUser) socket.emit('join', state.currentUser._id);
    });
    socket.on('new_post', function(post) {
      if (state.currentPage === 'feed' && state.feedTab === 'foryou') {
        state.posts.unshift(post);
        renderPosts(state.posts, 'posts-container');
      }
    });
    socket.on('notification', function(notif) {
      state.notifications.unshift({ id: notif._id, message: notif.message, icon: getNotifIcon(notif.type), time: notif.createdAt, read: false });
      state.unreadCount++;
      updateNotifBadge();
      showToast(notif.message, 'info');
    });
    socket.on('comment_added', function(data) {
      var t = document.getElementById('comments-' + data.postId);
      if (t && !t.classList.contains('hidden')) loadComments(data.postId);
    });
  } catch(e) { console.log('Socket not available'); }
}

function getNotifIcon(type) {
  var icons = { like:'❤️', dislike:'👎', comment:'💬', follow:'👤', reply:'💬', mention:'📣' };
  return icons[type] || '🔔';
}

// Utils
function $(id) { return document.getElementById(id); }
function esc(str) { return (str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function initials(name) { return (name||'').split(' ').map(function(w){return w[0]||'';}).join('').slice(0,2).toUpperCase(); }
function timeAgo(d) {
  var diff = (Date.now() - new Date(d)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff/60)+'m ago';
  if (diff < 86400) return Math.floor(diff/3600)+'h ago';
  return Math.floor(diff/86400)+'d ago';
}
function showToast(msg, type) {
  var t = $('toast');
  t.textContent = msg;
  t.className = 'toast '+(type||'info')+' show';
  setTimeout(function(){ t.className='toast'; }, 3000);
}
function avatarEl(name, size) {
  name = name||''; size = size||'';
  var pals = [
    'linear-gradient(135deg,#e87cad,#f4a0c4)',
    'linear-gradient(135deg,#f4a0c4,#fbbf24)',
    'linear-gradient(135deg,#c084fc,#e87cad)',
    'linear-gradient(135deg,#7ded9a,#e87cad)',
  ];
  var bg = pals[(name.charCodeAt(0)||0) % pals.length];
  return '<div class="avatar '+size+'" style="background:'+bg+'">'+initials(name)+'</div>';
}
function isAdmin() { return state.currentUser && state.currentUser.username === ADMIN_USERNAME; }

async function apiFetch(endpoint, opts) {
  opts = opts||{};
  if (state.isDemoMode) return window.demoFetch(endpoint, opts);
  var headers = {};
  if (state.token) headers['Authorization'] = 'Bearer '+state.token;
  if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  var res = await fetch(API+endpoint, Object.assign({},opts,{headers:Object.assign({},headers,opts.headers||{})}));
  var data = await res.json();
  if (!res.ok) throw new Error(data.message||'Error');
  return data;
}

// Auth
function showModal(type) {
  var o = $('modal-overlay');
  o.classList.remove('hidden'); o.style.display = 'flex';
  $('login-modal').classList.add('hidden');
  $('register-modal').classList.add('hidden');
  $(type+'-modal').classList.remove('hidden');
}

async function handleLogin(e) {
  e.preventDefault();
  var email = $('login-email').value.trim();
  var pw = $('login-password').value;
  $('login-error').textContent = '';
  if (!email||!pw) { $('login-error').textContent='Fill all fields'; return; }
  try {
    var data = await apiFetch('/auth/login',{method:'POST',body:JSON.stringify({email:email,password:pw})});
    state.token = data.token; state.currentUser = data.user;
    localStorage.setItem('ds_token',data.token);
    localStorage.setItem('ds_user',JSON.stringify(data.user));
    bootApp();
    showToast('Welcome back, '+data.user.name+'! 🌸','success');
  } catch(err){ $('login-error').textContent = err.message; }
}

async function handleRegister(e) {
  e.preventDefault();
  var name=$('reg-name').value.trim(), username=$('reg-username').value.trim();
  var email=$('reg-email').value.trim(), pw=$('reg-password').value;
  $('reg-error').textContent = '';
  if (!name||!username||!email||!pw){ $('reg-error').textContent='Fill all fields'; return; }
  try {
    var data = await apiFetch('/auth/register',{method:'POST',body:JSON.stringify({name:name,username:username,email:email,password:pw})});
    state.token = data.token; state.currentUser = data.user;
    localStorage.setItem('ds_token',data.token);
    localStorage.setItem('ds_user',JSON.stringify(data.user));
    bootApp();
    showToast('Welcome to DramaSphere, '+data.user.name+'! 🌸','success');
  } catch(err){ $('reg-error').textContent = err.message; }
}

function logout() {
  state.currentUser = null; state.token = null; state.isDemoMode = false;
  localStorage.removeItem('ds_user'); localStorage.removeItem('ds_token');
  $('app-shell').style.display = 'none';
  showLoginScreen();
}

// Sidebar
function updateSidebarUser() {
  var u = state.currentUser; if (!u) return;
  $('sidebar-avatar').textContent = initials(u.name);
  $('sidebar-name').textContent = u.name;
  $('sidebar-handle').textContent = '@'+u.username;
  if (isAdmin()) {
    $('sidebar-name').innerHTML = esc(u.name)+' <span class="admin-badge">👑 Admin</span>';
  }
}
function setupAdminNav() {
  $('admin-nav-section').style.display = isAdmin() ? 'block' : 'none';
}
function openMyProfile() {
  if (state.currentUser) viewProfile(state.currentUser._id);
}

// Navigation
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(function(p){p.classList.remove('active');});
  document.querySelectorAll('.nav-item').forEach(function(n){n.classList.remove('active');});
  var pg = $(page+'-page'); if(pg) pg.classList.add('active');
  var nv = $('nav-'+page); if(nv) nv.classList.add('active');
  state.currentPage = page;
  closeAllEmojiPickers();
  if (page==='feed') loadPosts();
  if (page==='explore') loadExploreUsers();
  if (page==='trending') loadTrendingPage();
  if (page==='notifications') { loadNotifications(); clearNotifBadge(); }
  if (page==='admin') loadAdminPanel();
  if (page==='sentiment') loadSentimentDashboard();
}

function switchFeedTab(tab, btn) {
  state.feedTab = tab;
  document.querySelectorAll('.tab').forEach(function(t){t.classList.remove('active');});
  btn.classList.add('active');
  loadPosts();
}

// Posts
async function loadPosts() {
  try {
    var endpoint = '/posts';
    if (state.feedTab === 'kdrama') endpoint = '/posts?type=K-Drama';
    else if (state.feedTab === 'cdrama') endpoint = '/posts?type=C-Drama';
    else if (state.feedTab === 'following') endpoint = '/posts/following';
    var data = await apiFetch(endpoint);
    state.posts = data;
    renderPosts(data, 'posts-container');
  } catch(err){ showToast('Could not load reviews','error'); }
}

function renderPosts(posts, containerId) {
  var c = $(containerId); if(!c) return;
  if (!posts||!posts.length) {
    c.innerHTML = '<div class="empty-state"><div>🌸</div><p>No reviews yet. Be the first!</p></div>';
    return;
  }
  c.innerHTML = posts.map(function(p,i){ return postCard(p,i); }).join('');
}

function renderText(text) {
  return esc(text).replace(/#(\w+)/g, '<span class="hashtag" onclick="viewHashtag(\'$1\')">#$1</span>');
}

function starsHtml(rating) {
  if (!rating) return '';
  var s = '';
  for (var i=1;i<=5;i++) s += '<span style="color:'+(i<=rating?'#fbbf24':'var(--text-dim)')+'">★</span>';
  return '<div style="margin-bottom:8px;font-size:1rem">'+s+' <span style="font-size:0.8rem;color:var(--text-muted)">'+rating+'/5</span></div>';
}

function postCard(post, i) {
  i = i||0;
  var me = state.currentUser;
  var liked = post.likes && me && post.likes.indexOf(me._id) > -1;
  var disliked = post.dislikes && me && post.dislikes.indexOf(me._id) > -1;
  var isOwner = me && post.author._id === me._id;
  var isFake = post.isFakeDetected;

  // Image
  var mediaHtml = '';
  if (post.image && post.image !== '') {
    var imgSrc = post.image;
    if (imgSrc.indexOf('/uploads/') === 0) imgSrc = API.replace('/api','') + imgSrc;
    mediaHtml = '<img class="post-image" src="'+imgSrc+'" alt="post image" onerror="this.style.display=\'none\'">';
  }
  if (post.video && post.video !== '') {
    var vSrc = post.video;
    if (vSrc.indexOf('/uploads/') === 0) vSrc = API.replace('/api','') + vSrc;
    mediaHtml = '<video controls style="width:100%;border-radius:12px;margin-bottom:12px;max-height:400px;background:#000"><source src="'+vSrc+'"></video>';
  }

  var tagHtml = '';
  if (post.dramaTitle) tagHtml = '<div class="drama-tag">🎬 '+esc(post.dramaTitle)+(post.dramaType?' · '+esc(post.dramaType):'')+'</div>';

  var fakeBadge = isFake ? '<span style="background:rgba(248,113,113,0.15);color:#f87171;border-radius:50px;padding:2px 8px;font-size:0.7rem;font-weight:600;margin-left:6px">⚠️ Suspected Fake</span>' : '';

  var bodyHtml = post.spoiler
    ? '<div class="spoiler-wrapper" id="sw-'+post._id+'" onclick="revealSpoiler(\''+post._id+'\')"><div class="spoiler-cover">⚠️ Spoiler — click to reveal</div><div class="spoiler-text hidden">'+renderText(post.content)+'</div></div>'
    : '<div class="post-body">'+renderText(post.content)+'</div>';

  var ownerActions = '';
  if (isOwner || isAdmin()) {
    ownerActions =
      '<button class="action-btn" onclick="editPost(\''+post._id+'\');event.stopPropagation()" title="Edit" style="font-size:0.9rem">✏️</button>'+
      '<button class="action-btn" onclick="deletePost(\''+post._id+'\');event.stopPropagation()" title="Delete" style="color:#f87171;font-size:0.9rem">🗑️</button>';
  }

  // Only show report for OTHER users (not yourself, not admin viewing own)
  var reportBtn = (!isOwner && !isAdmin())
    ? '<button class="action-btn" onclick="openReportModal(\''+post.author._id+'\');event.stopPropagation()" title="Report" style="font-size:0.9rem">🚩</button>'
    : '';

  return '<div class="post-card" style="animation-delay:'+(i*0.04)+'s" id="post-'+post._id+'">' +
    '<div onclick="viewProfile(\''+post.author._id+'\');event.stopPropagation()" style="flex-shrink:0">'+avatarEl(post.author.name)+'</div>' +
    '<div class="post-content">' +
      '<div class="post-header">' +
        '<span class="post-name" onclick="viewProfile(\''+post.author._id+'\');event.stopPropagation()">'+esc(post.author.name)+'</span>'+
        (post.author.username===ADMIN_USERNAME?'<span class="admin-badge">👑</span>':'')+
        fakeBadge+
        '<span class="post-handle">@'+esc(post.author.username)+'</span>'+
        '<span class="post-time">'+timeAgo(post.createdAt)+'</span>'+
      '</div>'+
      tagHtml+
      starsHtml(post.rating)+
      bodyHtml+
      mediaHtml+
      '<div class="post-actions" onclick="event.stopPropagation()">'+
        '<button class="'+(liked?'action-btn liked':'action-btn')+'" onclick="toggleLike(\''+post._id+'\',this,\'like\')">'+
          '<svg width="15" height="15" fill="'+(liked?'currentColor':'none')+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'+
          '<span>'+(post.likes?post.likes.length:0)+'</span>'+
        '</button>'+
        '<button class="'+(disliked?'action-btn disliked':'action-btn')+'" onclick="toggleLike(\''+post._id+'\',this,\'dislike\')">'+
          '<svg width="15" height="15" fill="'+(disliked?'currentColor':'none')+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z"/><path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>'+
          '<span>'+(post.dislikes?post.dislikes.length:0)+'</span>'+
        '</button>'+
        '<button class="action-btn" onclick="toggleComments(\''+post._id+'\')">'+
          '<svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'+
          '<span>'+(post.commentCount||0)+'</span>'+
        '</button>'+
        '<button class="action-btn" onclick="sharePost(\''+post._id+'\');event.stopPropagation()">'+
          '<svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>'+
        '</button>'+
        ownerActions+reportBtn+
      '</div>'+
      '<div class="comment-thread hidden" id="comments-'+post._id+'">'+
        '<div id="comment-list-'+post._id+'"></div>'+
        '<div class="comment-input-row" style="position:relative">'+
          avatarEl(me?me.name:'U','sm')+
          '<input class="comment-input" placeholder="Add a comment..." id="comment-input-'+post._id+'" onkeydown="handleCommentKey(event,\''+post._id+'\')">'+
          '<div class="emoji-picker-wrap">'+
            '<button class="icon-btn" style="width:28px;height:28px" onclick="toggleEmojiPicker(\'comment-emoji-'+post._id+'\')" title="Emoji">😊</button>'+
            '<div id="comment-emoji-'+post._id+'" class="comment-emoji-picker"></div>'+
          '</div>'+
          '<button class="btn btn-primary btn-sm" onclick="submitComment(\''+post._id+'\')">Reply</button>'+
        '</div>'+
      '</div>'+
    '</div>'+
  '</div>';
}

// Emoji Picker
function buildEmojiPicker(pickerId, targetInputId) {
  var picker = $(pickerId);
  if (!picker) return;
  if (picker.innerHTML === '') {
    picker.innerHTML = EMOJIS.map(function(e) {
      return '<button class="emoji-btn-item" onclick="insertEmoji(\''+pickerId+'\',\''+targetInputId+'\',\''+e+'\')">'+e+'</button>';
    }).join('');
  }
}

function toggleEmojiPicker(pickerId) {
  closeAllEmojiPickers();
  var picker = $(pickerId);
  if (!picker) return;

  // Determine target input
  var targetId = 'post-textarea';
  if (pickerId.indexOf('comment-emoji-') === 0) {
    targetId = 'comment-input-' + pickerId.replace('comment-emoji-', '');
  }

  buildEmojiPicker(pickerId, targetId);
  picker.classList.add('open');
  state.currentEmojiTarget = targetId;

  // Close when clicking outside
  setTimeout(function() {
    document.addEventListener('click', closeEmojiOnOutside);
  }, 0);
}

function closeEmojiOnOutside(e) {
  var pickers = document.querySelectorAll('.emoji-picker.open, .comment-emoji-picker.open');
  var clickedInside = false;
  pickers.forEach(function(p) {
    if (p.contains(e.target) || e.target.closest('.emoji-picker-wrap')) clickedInside = true;
  });
  if (!clickedInside) {
    closeAllEmojiPickers();
    document.removeEventListener('click', closeEmojiOnOutside);
  }
}

function closeAllEmojiPickers() {
  document.querySelectorAll('.emoji-picker, .comment-emoji-picker').forEach(function(p) {
    p.classList.remove('open');
  });
}

function insertEmoji(pickerId, targetId, emoji) {
  var inp = $(targetId);
  if (!inp) return;
  var start = inp.selectionStart || inp.value.length;
  var end = inp.selectionEnd || inp.value.length;
  inp.value = inp.value.slice(0, start) + emoji + inp.value.slice(end);
  inp.selectionStart = inp.selectionEnd = start + emoji.length;
  inp.focus();
  if (targetId === 'post-textarea') updateCharCount();
  closeAllEmojiPickers();
}

// Create Post
async function createPost() {
  var content = $('post-textarea').value.trim();
  if (!content && !state.selectedMedia) return showToast('Write a review or add media!','error');
  if (content.length > 1000) return showToast('Max 1000 characters','error');
  try {
    var post;
    var dramaTitle = $('drama-title-input').value.trim();
    var dramaType = $('drama-type-select').value;
    if (state.selectedMedia) {
      var fd = new FormData();
      fd.append('content', content);
      if (dramaTitle) fd.append('dramaTitle', dramaTitle);
      if (dramaType) fd.append('dramaType', dramaType);
      if (state.rating) fd.append('rating', state.rating);
      if (state.spoiler) fd.append('spoiler', 'true');
      if (state.selectedMediaType === 'image') fd.append('image', state.selectedMedia);
      else fd.append('video', state.selectedMedia);
      post = await apiFetch('/posts',{method:'POST',body:fd});
    } else {
      post = await apiFetch('/posts',{method:'POST',body:JSON.stringify({
        content:content, dramaTitle:dramaTitle, dramaType:dramaType,
        rating:state.rating, spoiler:state.spoiler
      })});
    }
    state.posts.unshift(post);
    renderPosts(state.posts,'posts-container');
    $('post-textarea').value='';
    $('drama-title-input').value='';
    $('drama-type-select').value='';
    setRating(0); state.spoiler=false;
    $('spoiler-tag').classList.add('hidden');
    $('spoiler-btn').style.color='';
    removeMedia(); updateCharCount();
    showToast('Review posted! 🌸','success');
    loadTrendingPanel();
  } catch(err){ showToast(err.message,'error'); }
}

// Edit / Delete
function editPost(postId) {
  var post = state.posts.find(function(p){return p._id===postId;});
  if (!post) return;
  $('edit-post-id').value = postId;
  $('edit-content').value = post.content;
  $('edit-modal-overlay').classList.remove('hidden');
  $('edit-modal-overlay').style.display='flex';
}
function closeEditModal() {
  $('edit-modal-overlay').classList.add('hidden');
  $('edit-modal-overlay').style.display='none';
}
async function saveEdit() {
  var postId = $('edit-post-id').value;
  var content = $('edit-content').value.trim();
  if (!content) return showToast('Content cannot be empty','error');
  try {
    await apiFetch('/posts/'+postId,{method:'PUT',body:JSON.stringify({content:content})});
    var idx = state.posts.findIndex(function(p){return p._id===postId;});
    if (idx>-1) { state.posts[idx].content = content; renderPosts(state.posts,'posts-container'); }
    closeEditModal();
    showToast('Review updated!','success');
  } catch(err){ showToast(err.message,'error'); }
}
async function deletePost(postId) {
  if (!confirm('Delete this review?')) return;
  try {
    await apiFetch('/posts/'+postId,{method:'DELETE'});
    state.posts = state.posts.filter(function(p){return p._id!==postId;});
    renderPosts(state.posts,'posts-container');
    showToast('Review deleted','success');
  } catch(err){ showToast(err.message,'error'); }
}

// Likes
async function toggleLike(postId, btn, type) {
  try {
    var data = await apiFetch('/posts/'+postId+'/'+type,{method:'PUT'});
    var post = state.posts.find(function(p){return p._id===postId;});
    if (post) { post.likes=data.likes; post.dislikes=data.dislikes; }
    var liked = type==='like' && data.likes && data.likes.indexOf(state.currentUser._id)>-1;
    var disliked = type==='dislike' && data.dislikes && data.dislikes.indexOf(state.currentUser._id)>-1;
    if (type==='like'){
      btn.className=liked?'action-btn liked':'action-btn';
      btn.querySelector('svg').setAttribute('fill',liked?'currentColor':'none');
      btn.querySelector('span').textContent=(data.likes?data.likes.length:0);
    } else {
      btn.className=disliked?'action-btn disliked':'action-btn';
      btn.querySelector('svg').setAttribute('fill',disliked?'currentColor':'none');
      btn.querySelector('span').textContent=(data.dislikes?data.dislikes.length:0);
    }
  } catch(err){ showToast(err.message,'error'); }
}

// Comments
async function toggleComments(postId) {
  var t = $('comments-'+postId);
  t.classList.toggle('hidden');
  if (!t.classList.contains('hidden')) {
    await loadComments(postId);
    var inp = $('comment-input-'+postId); if(inp) inp.focus();
  }
}
async function loadComments(postId) {
  try {
    var comments = await apiFetch('/posts/'+postId+'/comments');
    var list = $('comment-list-'+postId);
    if (!comments.length) { list.innerHTML='<p style="font-size:0.83rem;color:var(--text-muted);padding:8px 0">No replies yet</p>'; return; }
    list.innerHTML = comments.map(function(c){
      var cLiked = c.likes && state.currentUser && c.likes.indexOf(state.currentUser._id)>-1;
      return '<div class="comment-item">'+avatarEl(c.author.name,'sm')+
        '<div class="comment-bubble">'+
          '<div class="comment-author">'+esc(c.author.name)+'</div>'+
          renderText(c.content)+
          '<div class="comment-actions">'+
            '<button class="comment-like-btn '+(cLiked?'liked':'')+'" onclick="likeComment(\''+c._id+'\',this)">'+
              '<svg width="12" height="12" fill="'+(cLiked?'currentColor':'none')+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'+
              ' '+(c.likes?c.likes.length:0)+
            '</button>'+
          '</div>'+
        '</div>'+
      '</div>';
    }).join('');
  } catch(err){ console.error(err); }
}
function handleCommentKey(e, postId) {
  if (e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); submitComment(postId); }
}
async function submitComment(postId) {
  var inp = $('comment-input-'+postId);
  var content = inp.value.trim(); if(!content) return;
  try {
    await apiFetch('/posts/'+postId+'/comments',{method:'POST',body:JSON.stringify({content:content})});
    inp.value='';
    await loadComments(postId);
    var post=state.posts.find(function(p){return p._id===postId;});
    if(post) post.commentCount=(post.commentCount||0)+1;
    showToast('Reply posted!','success');
  } catch(err){ showToast(err.message,'error'); }
}
async function likeComment(commentId, btn) {
  try {
    var data = await apiFetch('/comments/'+commentId+'/like',{method:'PUT'});
    var liked = data.likes && data.likes.indexOf(state.currentUser._id)>-1;
    btn.className = 'comment-like-btn '+(liked?'liked':'');
    btn.querySelector('svg').setAttribute('fill',liked?'currentColor':'none');
    btn.lastChild.textContent = ' '+(data.likes?data.likes.length:0);
  } catch(err){ showToast(err.message,'error'); }
}

function sharePost(postId) {
  var url = 'https://malini337.github.io/dramasphere';
  if(navigator.clipboard) navigator.clipboard.writeText(url);
  showToast('Link copied! 🔗','success');
}

// Spoiler
function toggleSpoiler() {
  state.spoiler = !state.spoiler;
  $('spoiler-tag').classList.toggle('hidden', !state.spoiler);
  $('spoiler-btn').style.color = state.spoiler ? 'var(--accent)' : '';
  showToast(state.spoiler?'Spoiler warning added':'Spoiler warning removed');
}
function revealSpoiler(postId) {
  var sw = $('sw-'+postId); if(!sw) return;
  var cover = sw.querySelector('.spoiler-cover');
  var text = sw.querySelector('.spoiler-text');
  if(cover) cover.style.display='none';
  if(text) text.classList.remove('hidden');
}

// Rating
function setRating(n) {
  state.rating = n;
  var stars = $('star-input').querySelectorAll('.star-inp');
  stars.forEach(function(s,i){ s.style.color = i<n ? '#fbbf24' : 'var(--text-dim)'; });
}

// Media
function handleMediaSelect(input) {
  var file = input.files[0]; if(!file) return;
  var isImg = file.type.startsWith('image/');
  var isVid = file.type.startsWith('video/');
  if (!isImg && !isVid) { showToast('Images and videos only','error'); return; }
  if (file.size > 50*1024*1024) { showToast('Max 50MB','error'); return; }
  state.selectedMedia = file;
  state.selectedMediaType = isImg ? 'image' : 'video';
  var reader = new FileReader();
  reader.onload = function(e) {
    var preview = $('media-preview-box');
    var el = isImg
      ? '<img src="'+e.target.result+'" style="width:100%;max-height:250px;object-fit:contain;border-radius:10px;border:1px solid var(--border);background:var(--surface2)">'
      : '<video src="'+e.target.result+'" controls style="width:100%;border-radius:10px;max-height:220px"></video>';
    preview.innerHTML='<div style="position:relative;margin-top:10px">'+el+
      '<button onclick="removeMedia()" style="position:absolute;top:6px;right:6px;background:rgba(0,0,0,0.7);border:none;color:white;border-radius:50%;width:26px;height:26px;cursor:pointer;font-size:14px;line-height:1;z-index:10">x</button></div>';
    preview.style.display='block';
  };
  reader.readAsDataURL(file);
}
function removeMedia() {
  state.selectedMedia=null; state.selectedMediaType=null;
  var p=$('media-preview-box'); if(p){p.innerHTML='';p.style.display='none';}
  var i=$('media-file-input'); if(i) i.value='';
}

// Hashtags
function liveHashtagSuggest(ta) {
  var val = ta.value;
  var match = val.match(/#(\w*)$/);
  var drop = $('hashtag-suggestions');
  if (!match) { drop.classList.add('hidden'); return; }
  var query = match[1].toLowerCase();
  var results = POPULAR_HASHTAGS.filter(function(h){ return h.toLowerCase().indexOf(query)===0; }).slice(0,6);
  if (!results.length) { drop.classList.add('hidden'); return; }
  drop.innerHTML = results.map(function(h){
    return '<div class="hashtag-option" onclick="insertHashtag(\''+h+'\')">#'+h+'</div>';
  }).join('');
  drop.classList.remove('hidden');
}
function insertHashtag(tag) {
  var ta = $('post-textarea');
  ta.value = ta.value.replace(/#\w*$/, '#'+tag+' ');
  $('hashtag-suggestions').classList.add('hidden');
  ta.focus();
}

function updateCharCount() {
  var val = $('post-textarea').value;
  var c = $('char-count'), rem = 1000-val.length;
  c.textContent=rem;
  c.style.color=rem<100?'var(--accent2)':'var(--text-dim)';
  $('hashtag-suggestions').classList.add('hidden');
}

async function viewHashtag(tag) {
  navigateTo('hashtag');
  $('hashtag-page-title').textContent = '#'+tag;
  $('hashtag-page-count').textContent = 'Loading...';
  try {
    var posts = await apiFetch('/posts/hashtag/'+tag);
    $('hashtag-page-count').textContent = posts.length+' posts';
    renderPosts(posts, 'hashtag-posts');
  } catch(err){
    $('hashtag-page-count').textContent = '';
    $('hashtag-posts').innerHTML='<div class="empty-state"><div>🌸</div><p>No posts found</p></div>';
  }
}

// Profile
async function viewProfile(userId) {
  if (!userId) return;
  navigateTo('profile');
  try {
    var results = await Promise.all([apiFetch('/users/'+userId), apiFetch('/users/'+userId+'/posts')]);
    renderProfile(results[0], results[1]);
  } catch(err){ showToast('Could not load profile','error'); }
}

function renderProfile(user, posts) {
  var me = state.currentUser;
  var isMe = user._id === me._id;
  var isFollowing = user.followers && user.followers.indexOf(me._id)>-1;

  // No follow button for yourself
  var actionBtn = '';
  if (!isMe) {
    actionBtn = '<button class="btn '+(isFollowing?'btn-outline':'btn-primary')+' btn-sm" onclick="toggleFollow(\''+user._id+'\',this)">'+(isFollowing?'Following ✓':'Follow')+'</button>';
  } else {
    actionBtn = '<span class="admin-badge" style="background:var(--surface2);color:var(--text-muted)">You</span>';
  }

  var adminBadge = user.username===ADMIN_USERNAME ? '<span class="admin-badge">👑 Admin</span>' : '';

  var sentMap={Positive:0,Negative:0,Neutral:0};
  posts.forEach(function(p){ var s=analyzeSentiment(p.content); sentMap[s]++; });

  $('profile-page').innerHTML =
    '<div class="feed-header" style="gap:12px">'+
      '<button class="icon-btn" onclick="navigateTo(\'feed\')"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg></button>'+
      '<h1>Profile</h1>'+
    '</div>'+
    '<div class="profile-banner"></div>'+
    '<div class="profile-info-row">'+
      '<div class="profile-avatar-wrap"><div class="profile-avatar">'+initials(user.name)+'</div>'+actionBtn+'</div>'+
      '<div class="profile-name">'+esc(user.name)+adminBadge+'</div>'+
      '<div class="profile-handle">@'+esc(user.username)+'</div>'+
      (user.bio?'<div class="profile-bio">'+esc(user.bio)+'</div>':'')+
      '<div style="display:flex;gap:12px;margin-top:8px;flex-wrap:wrap">'+
        '<span style="font-size:0.8rem;color:#34d399">😊 '+sentMap.Positive+' positive</span>'+
        '<span style="font-size:0.8rem;color:#f87171">😔 '+sentMap.Negative+' negative</span>'+
        '<span style="font-size:0.8rem;color:#94a3b8">😐 '+sentMap.Neutral+' neutral</span>'+
      '</div>'+
      '<div class="profile-stats" style="margin-top:12px">'+
        '<div class="stat"><div class="stat-num">'+posts.length+'</div><div class="stat-label">Reviews</div></div>'+
        '<div class="stat"><div class="stat-num">'+(user.followers?user.followers.length:0)+'</div><div class="stat-label">Followers</div></div>'+
        '<div class="stat"><div class="stat-num">'+(user.following?user.following.length:0)+'</div><div class="stat-label">Following</div></div>'+
      '</div>'+
      (!isMe&&!isAdmin()?'<button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="openReportModal(\''+user._id+'\')">🚩 Report</button>':'')+
      (isAdmin()&&!isMe?'<button class="btn btn-sm" style="background:#ef4444;color:white;margin-top:12px;margin-left:8px" onclick="adminToggleBan(\''+user._id+'\',\''+esc(user.name)+'\')">🚫 Block</button>':'')+
    '</div>'+
    '<div>'+(posts.length?posts.map(function(p,i){return postCard(p,i);}).join(''):'<div class="empty-state"><div>🌸</div><p>No reviews yet</p></div>')+'</div>';
}

async function toggleFollow(userId, btn) {
  if (userId === state.currentUser._id) { showToast('You cannot follow yourself!','error'); return; }
  try {
    var data = await apiFetch('/users/'+userId+'/follow',{method:'PUT'});
    var following = data.followers && data.followers.indexOf(state.currentUser._id)>-1;
    btn.textContent = following?'Following ✓':'Follow';
    btn.className = 'btn '+(following?'btn-outline':'btn-primary')+' btn-sm';
    showToast(following?'Following! 🌸':'Unfollowed','success');
  } catch(err){ showToast(err.message,'error'); }
}

// Notifications
function updateNotifBadge() {
  var b = $('notif-badge');
  if (state.unreadCount > 0) {
    b.textContent = state.unreadCount > 9 ? '9+' : state.unreadCount;
    b.style.display = 'inline-flex';
  } else { b.style.display = 'none'; }
}
function clearNotifBadge() {
  state.unreadCount = 0; updateNotifBadge();
  if (!state.isDemoMode) apiFetch('/notifications/mark-all-read',{method:'PUT'}).catch(function(){});
}
async function loadNotificationsCount() {
  if (state.isDemoMode) return;
  try {
    var data = await apiFetch('/notifications/unread-count');
    state.unreadCount = data.count || 0;
    updateNotifBadge();
  } catch(err){}
}
async function loadNotifications() {
  var list = $('notif-list'); if(!list) return;
  try {
    var notifs = state.isDemoMode ? state.notifications : await apiFetch('/notifications');
    if (!notifs||!notifs.length) {
      list.innerHTML='<div class="empty-state"><div>🔔</div><p>No notifications yet</p></div>'; return;
    }
    list.innerHTML = notifs.map(function(n){
      var icon = n.icon || getNotifIcon(n.type) || '🔔';
      var msg = n.message || '';
      var time = n.createdAt || n.time || new Date().toISOString();
      return '<div class="post-card '+(n.read?'':'notif-unread')+'" style="cursor:default">'+
        '<div style="font-size:1.5rem;flex-shrink:0">'+icon+'</div>'+
        '<div class="post-content">'+
          '<div class="post-body" style="font-size:0.9rem">'+esc(msg)+'</div>'+
          '<div style="font-size:0.78rem;color:var(--text-dim);margin-top:4px">'+timeAgo(time)+'</div>'+
        '</div>'+
      '</div>';
    }).join('');
  } catch(err){ list.innerHTML='<div class="empty-state"><div>🔔</div><p>No notifications yet</p></div>'; }
}
async function markAllReadAPI() {
  clearNotifBadge(); loadNotifications();
  showToast('All notifications cleared');
}

// Sentiment
function analyzeSentiment(text) {
  text = (text||'').toLowerCase();
  var pos = ['love','amazing','beautiful','perfect','fantastic','great','wonderful','best','adorable','heartwarming','recommend','obsessed','brilliant','masterpiece','stunning','incredible','favorite','superb','brilliant'];
  var neg = ['boring','bad','terrible','worst','hate','disappointing','awful','skip','waste','slow','frustrating','overrated','horrible'];
  var p=0,n=0;
  pos.forEach(function(w){if(text.indexOf(w)>-1)p++;});
  neg.forEach(function(w){if(text.indexOf(w)>-1)n++;});
  if(p>n) return 'Positive';
  if(n>p) return 'Negative';
  return 'Neutral';
}

function detectFake(text, rating) {
  text = (text||'').toLowerCase();
  var score = 0;
  if (/(.)\1{4,}/.test(text)) score++;
  if (/\b(buy now|click here|visit|promo|discount|earn money)\b/.test(text)) score += 2;
  if (/[!]{3,}/.test(text)) score++;
  if (text.length < 15 && rating >= 5) score += 2;
  return score >= 2;
}

// Explore
async function loadExploreUsers() {
  try {
    var users = await apiFetch('/users/suggested');
    $('explore-users').innerHTML = users.map(function(u){
      return '<div class="suggest-item" style="padding:14px 0;border-bottom:1px solid var(--border)">'+
        '<div onclick="viewProfile(\''+u._id+'\')" style="cursor:pointer">'+avatarEl(u.name)+'</div>'+
        '<div class="suggest-info" onclick="viewProfile(\''+u._id+'\')" style="cursor:pointer">'+
          '<div class="suggest-name">'+esc(u.name)+'</div>'+
          '<div class="suggest-handle">@'+esc(u.username)+'</div>'+
        '</div>'+
        '<button class="btn btn-primary btn-sm" onclick="toggleFollow(\''+u._id+'\',this)">Follow</button>'+
      '</div>';
    }).join('');
  } catch(err){ console.error(err); }
}
async function loadSuggestedUsers() {
  try {
    var users = await apiFetch('/users/suggested');
    $('suggested-users').innerHTML = users.map(function(u){
      return '<div class="suggest-item">'+avatarEl(u.name,'sm')+
        '<div class="suggest-info"><div class="suggest-name truncate">'+esc(u.name)+'</div><div class="suggest-handle">@'+esc(u.username)+'</div></div>'+
        '<button class="btn btn-primary btn-sm" onclick="toggleFollow(\''+u._id+'\',this)">Follow</button>'+
      '</div>';
    }).join('');
  } catch(err){ $('suggested-users').innerHTML='<p style="font-size:0.83rem;color:var(--text-muted)">No suggestions</p>'; }
}

// Trending
async function loadTrendingPanel() {
  try {
    var data = await apiFetch('/posts/trending/hashtags');
    if (data && data.length) {
      $('trending-panel').innerHTML = data.map(function(h){
        return '<div class="trend-item" onclick="viewHashtag(\''+esc(h._id)+'\')">'+
          '<div class="trend-name">#'+esc(h._id)+'</div>'+
          '<div class="trend-count">'+h.count+' posts</div>'+
        '</div>';
      }).join('');
      return;
    }
  } catch(e){}
  // Fallback with drama names
  var dramas = [
    {tag:'HiddenLove',count:'2.4K'},
    {tag:'WhenIFlyTowardsYou',count:'1.8K'},
    {tag:'QueenOfTears',count:'1.6K'},
    {tag:'FirstFrost',count:'1.2K'},
    {tag:'SuspiciousPartner',count:'980'},
    {tag:'NirvanaInFire',count:'856'},
    {tag:'AllOfUsAreDead',count:'742'},
    {tag:'Squidgame',count:'698'},
  ];
  $('trending-panel').innerHTML = dramas.map(function(d){
    return '<div class="trend-item" onclick="viewHashtag(\''+d.tag+'\')">'+
      '<div class="trend-name">#'+d.tag+'</div>'+
      '<div class="trend-count">'+d.count+' posts</div>'+
    '</div>';
  }).join('');
}

async function loadTrendingPage() {
  var tags = ['HiddenLove','QueenOfTears','WhenIFlyTowardsYou','FirstFrost','SuspiciousPartner','NirvanaInFire','AllOfUsAreDead','Squidgame','KDrama','CDrama','BLDrama'];
  $('trending-hashtags').innerHTML = tags.map(function(t){
    return '<button class="hashtag-chip" onclick="viewHashtag(\''+t+'\')"> #'+t+'</button>';
  }).join('');
  try {
    var posts = await apiFetch('/posts');
    renderPosts(posts, 'trending-posts');
  } catch(err){}
}

// Search
var searchTimeout;
async function handleSideSearch(e) {
  var q = e.target.value.trim();
  clearTimeout(searchTimeout);
  var res = $('side-search-results');
  if (!q){ res.classList.add('hidden'); return; }
  searchTimeout = setTimeout(async function(){
    try {
      var users = await apiFetch('/users/search?q='+encodeURIComponent(q));
      if (!users.length){ res.classList.add('hidden'); return; }
      res.innerHTML = users.map(function(u){
        return '<div class="suggest-item" onclick="viewProfile(\''+u._id+'\')" style="cursor:pointer">'+
          avatarEl(u.name,'sm')+
          '<div class="suggest-info"><div class="suggest-name">'+esc(u.name)+'</div><div class="suggest-handle">@'+esc(u.username)+'</div></div>'+
          '</div>';
      }).join('');
      res.classList.remove('hidden');
    } catch(err){}
  },300);
}
async function handleExploreSearch(e) {
  var q = e.target.value.trim();
  var res = $('explore-search-results');
  if (!q){ res.innerHTML=''; return; }
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(async function(){
    try {
      var users = await apiFetch('/users/search?q='+encodeURIComponent(q));
      if (!users.length){ res.innerHTML='<p style="color:var(--text-muted);padding:8px">No results</p>'; return; }
      res.innerHTML='<h3 class="section-title">Users</h3>'+users.map(function(u){
        return '<div class="suggest-item" style="padding:10px 0;border-bottom:1px solid var(--border)">'+
          '<div onclick="viewProfile(\''+u._id+'\')" style="cursor:pointer">'+avatarEl(u.name)+'</div>'+
          '<div class="suggest-info" onclick="viewProfile(\''+u._id+'\')" style="cursor:pointer">'+
            '<div class="suggest-name">'+esc(u.name)+'</div>'+
            '<div class="suggest-handle">@'+esc(u.username)+'</div>'+
          '</div>'+
          '<button class="btn btn-primary btn-sm" onclick="toggleFollow(\''+u._id+'\',this)">Follow</button>'+
        '</div>';
      }).join('');
    } catch(err){}
  },300);
}

// Report
function openReportModal(userId) {
  $('report-target-id').value = userId;
  $('report-modal-overlay').classList.remove('hidden');
  $('report-modal-overlay').style.display='flex';
}
function closeReportModal() {
  $('report-modal-overlay').classList.add('hidden');
  $('report-modal-overlay').style.display='none';
}
async function submitReport() {
  var userId = $('report-target-id').value;
  var reason = $('report-reason').value;
  var details = $('report-details').value;
  try {
    await apiFetch('/users/'+userId+'/report',{method:'POST',body:JSON.stringify({reason:reason,details:details})});
    closeReportModal();
    showToast('Report submitted. Thank you! 🌸','success');
  } catch(err){ showToast(err.message,'error'); }
}

// Admin
var adminTab = 'users';
function switchAdminTab(tab, btn) {
  adminTab = tab;
  document.querySelectorAll('.admin-tab').forEach(function(t){t.classList.remove('active');});
  btn.classList.add('active');
  loadAdminContent(tab);
}
async function loadAdminPanel() {
  if (!isAdmin()) { navigateTo('feed'); showToast('Admin only!','error'); return; }
  loadAdminContent('users');
}
async function loadAdminContent(tab) {
  var c = $('admin-content');
  if (tab==='users') {
    try {
      var users = await apiFetch('/admin/users');
      c.innerHTML='<div style="margin-top:16px">'+users.map(function(u){
        return '<div style="display:flex;align-items:center;gap:12px;padding:14px;background:var(--surface);border-radius:10px;margin-bottom:10px;border:1px solid var(--border)">'+
          avatarEl(u.name)+
          '<div style="flex:1;min-width:0">'+
            '<div style="font-weight:600">'+esc(u.name)+(u.username===ADMIN_USERNAME?'<span class="admin-badge">👑</span>':'')+'</div>'+
            '<div style="font-size:0.8rem;color:var(--text-muted)">@'+esc(u.username)+' · '+esc(u.email)+'</div>'+
            '<div style="font-size:0.76rem;color:var(--text-dim)">'+(u.posts||0)+' reviews'+(u.banned?' · 🚫 Banned':'')+'</div>'+
          '</div>'+
          (u.username!==ADMIN_USERNAME?
            '<div style="display:flex;gap:8px">'+
              '<button class="btn btn-sm '+(u.banned?'btn-primary':'btn-outline')+'" onclick="adminToggleBan(\''+u._id+'\',\''+esc(u.name)+'\')">'+(u.banned?'Unblock':'Block')+'</button>'+
              '<button class="btn btn-sm" style="background:#ef4444;color:white" onclick="adminDeleteUser(\''+u._id+'\',\''+esc(u.name)+'\')">Remove</button>'+
            '</div>':'')+
        '</div>';
      }).join('')+'</div>';
    } catch(err){ c.innerHTML='<p style="color:var(--text-muted);padding:20px">Could not load users</p>'; }
  }
  else if (tab==='reports') {
    try {
      var reports = await apiFetch('/admin/reports');
      if (!reports.length){ c.innerHTML='<div class="empty-state"><div>✅</div><p>No pending reports</p></div>'; return; }
      c.innerHTML='<div style="margin-top:16px">'+reports.map(function(r){
        return '<div style="padding:14px;background:var(--surface);border-radius:10px;margin-bottom:10px;border:1px solid var(--border)">'+
          '<div style="font-weight:600">🚩 '+esc(r.reason)+'</div>'+
          '<div style="font-size:0.83rem;color:var(--text-muted);margin:4px 0">'+esc(r.details||'')+'</div>'+
          '<div style="font-size:0.76rem;color:var(--text-dim)">'+timeAgo(r.createdAt)+'</div>'+
          '<button class="btn btn-sm btn-outline" style="margin-top:8px" onclick="adminDismissReport(\''+r._id+'\')">Dismiss</button>'+
        '</div>';
      }).join('')+'</div>';
    } catch(err){ c.innerHTML='<div class="empty-state"><div>📭</div><p>No reports</p></div>'; }
  }
  else if (tab==='fake') {
    var fakePosts = state.posts.filter(function(p){return p.isFakeDetected;});
    if (!fakePosts.length){ c.innerHTML='<div class="empty-state"><div>✅</div><p>No suspected fake reviews</p></div>'; return; }
    c.innerHTML='<div style="margin-top:16px">'+fakePosts.map(function(p,i){return postCard(p,i);}).join('')+'</div>';
  }
  else if (tab==='posts') {
    c.innerHTML='<div style="margin-top:16px">'+(state.posts.length?state.posts.map(function(p,i){return postCard(p,i);}).join(''):'<div class="empty-state"><div>🌸</div><p>No posts yet</p></div>')+'</div>';
  }
}
async function adminToggleBan(userId, name) {
  try {
    await apiFetch('/admin/users/'+userId+'/ban',{method:'PUT'});
    showToast('User status updated for '+name,'success');
    loadAdminContent('users');
  } catch(err){ showToast(err.message,'error'); }
}
async function adminDeleteUser(userId, name) {
  if (!confirm('Permanently remove '+name+'?')) return;
  try {
    await apiFetch('/admin/users/'+userId,{method:'DELETE'});
    showToast(name+' removed','success');
    loadAdminContent('users');
  } catch(err){ showToast(err.message,'error'); }
}
async function adminDismissReport(reportId) {
  try {
    await apiFetch('/admin/reports/'+reportId,{method:'DELETE'});
    showToast('Report dismissed');
    loadAdminContent('reports');
  } catch(err){ showToast(err.message,'error'); }
}

// Sentiment Dashboard
function loadSentimentDashboard() {
  if (!isAdmin()) { navigateTo('feed'); return; }
  var c = $('sentiment-content');
  var posts = state.posts;
  var counts = {Positive:0,Negative:0,Neutral:0};
  var byDrama = {};
  posts.forEach(function(p){
    var s = analyzeSentiment(p.content);
    counts[s]++;
    if (p.dramaTitle) {
      if (!byDrama[p.dramaTitle]) byDrama[p.dramaTitle]={pos:0,neg:0,neu:0,total:0};
      byDrama[p.dramaTitle].total++;
      if(s==='Positive') byDrama[p.dramaTitle].pos++;
      else if(s==='Negative') byDrama[p.dramaTitle].neg++;
      else byDrama[p.dramaTitle].neu++;
    }
  });
  var total = posts.length||1;
  var fakePosts = posts.filter(function(p){return p.isFakeDetected;});
  function sentCard(label,count,color){
    var pct=Math.round(count/total*100);
    return '<div class="panel-card" style="border-color:'+color+'40;text-align:center">'+
      '<div style="font-size:1.6rem;font-weight:800;color:'+color+'">'+count+'</div>'+
      '<div style="font-size:0.85rem;color:var(--text-muted);margin-top:4px">'+label+'</div>'+
      '<div style="font-size:0.75rem;color:var(--text-dim)">'+pct+'% of reviews</div>'+
    '</div>';
  }
  c.innerHTML=
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-bottom:20px">'+
      sentCard('😊 Positive',counts.Positive,'#34d399')+
      sentCard('😐 Neutral',counts.Neutral,'#94a3b8')+
      sentCard('😔 Negative',counts.Negative,'#f87171')+
      sentCard('⚠️ Fake Detected',fakePosts.length,'#fbbf24')+
    '</div>'+
    '<div class="panel-card" style="margin-bottom:16px">'+
      '<div class="panel-title">Sentiment by Drama</div>'+
      (Object.keys(byDrama).length ? Object.keys(byDrama).map(function(d){
        var dr=byDrama[d];
        var posW=Math.round(dr.pos/dr.total*100);
        var negW=Math.round(dr.neg/dr.total*100);
        var neuW=100-posW-negW;
        return '<div style="margin-bottom:14px">'+
          '<div style="font-weight:600;margin-bottom:6px">🎬 '+esc(d)+'</div>'+
          '<div style="height:10px;border-radius:5px;overflow:hidden;display:flex;background:var(--surface2)">'+
            '<div style="width:'+posW+'%;background:#34d399"></div>'+
            '<div style="width:'+neuW+'%;background:#94a3b8"></div>'+
            '<div style="width:'+negW+'%;background:#f87171"></div>'+
          '</div>'+
          '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">'+posW+'% positive · '+neuW+'% neutral · '+negW+'% negative</div>'+
        '</div>';
      }).join('') : '<p style="color:var(--text-muted)">Tag dramas in posts to see analysis</p>')+
    '</div>'+
    '<div class="panel-card">'+
      '<div class="panel-title">⚠️ Suspected Fake Reviews ('+fakePosts.length+')</div>'+
      (fakePosts.length?fakePosts.map(function(p,i){return postCard(p,i);}).join(''):'<p style="color:var(--text-muted)">No fake reviews detected</p>')+
    '</div>';
}

// DEMO MODE
function enableDemoMode(skipBoot) {
  state.isDemoMode = true;
  var admin = {_id:'u_admin',name:'Malini S',username:'maliniverse',email:'malinisekar474@gmail.com',bio:'🌸 Founder of DramaSphere. K/C Drama addict.',followers:['u2','u3'],following:['u2'],createdAt:new Date().toISOString()};
  var users = [
    admin,
    {_id:'u2',name:'Drama Queen',username:'dramaqueen',bio:'K-Drama since 2015',followers:['u_admin'],following:['u_admin'],createdAt:new Date().toISOString()},
    {_id:'u3',name:'ChenFan',username:'chenfan',bio:'NIF obsessed!',followers:[],following:[],createdAt:new Date().toISOString()},
    {_id:'u4',name:'Cutie Fangirl',username:'cutie_fangirl',bio:'BL & K-Drama lover',followers:[],following:[],createdAt:new Date().toISOString()},
  ];
  var posts = [
    {_id:'p1',author:users[0],content:'Hidden Love is absolutely beautiful! Zhao Lusi and Chen Zheyuan have the most natural chemistry. Every episode was a joy. #HiddenLove #CDrama #ZhaoLusi',dramaTitle:'Hidden Love',dramaType:'C-Drama',rating:5,likes:['u2','u3'],dislikes:[],commentCount:3,spoiler:false,isFakeDetected:false,image:'',createdAt:new Date(Date.now()-3600000).toISOString()},
    {_id:'p2',author:users[1],content:'Queen of Tears episode 16 destroyed me emotionally. Kim Soo-hyun is incredible. The ending was perfect! #QueenOfTears #KDrama',dramaTitle:'Queen of Tears',dramaType:'K-Drama',rating:5,likes:['u_admin'],dislikes:[],commentCount:5,spoiler:true,isFakeDetected:false,image:'',createdAt:new Date(Date.now()-7200000).toISOString()},
    {_id:'p3',author:users[2],content:'Nirvana in Fire is the greatest drama ever made. The plot, politics, friendship - nothing compares. 10 years later still hits different. #NirvanaInFire #CDrama #MustWatch',dramaTitle:'Nirvana in Fire',dramaType:'C-Drama',rating:5,likes:['u_admin','u2'],dislikes:[],commentCount:4,spoiler:false,isFakeDetected:false,image:'',createdAt:new Date(Date.now()-86400000).toISOString()},
    {_id:'p4',author:users[3],content:'When I Fly Towards You is so sweet and heartwarming. The OTP is adorable! Definitely recommend. #WhenIFlyTowardsYou #CDrama #RomCom',dramaTitle:'When I Fly Towards You',dramaType:'C-Drama',rating:4,likes:['u_admin','u2'],dislikes:[],commentCount:2,spoiler:false,isFakeDetected:false,image:'',createdAt:new Date(Date.now()-172800000).toISOString()},
  ];
  var reports = [];
  state.notifications = [
    {id:1,message:'Drama Queen liked your review of Hidden Love',icon:'❤️',time:new Date(Date.now()-3600000).toISOString(),read:false},
    {id:2,message:'ChenFan started following you',icon:'👤',time:new Date(Date.now()-7200000).toISOString(),read:false},
    {id:3,message:'Cutie Fangirl replied: "Same!! Best drama ever!"',icon:'💬',time:new Date(Date.now()-86400000).toISOString(),read:false},
  ];
  state.unreadCount = 3;

  window.demoFetch = async function(endpoint, opts) {
    opts = opts||{};
    await new Promise(function(r){setTimeout(r,150);});
    if (endpoint==='/auth/login'||endpoint==='/auth/register') return {token:'demo',user:admin};
    if (endpoint==='/health') return {status:'ok'};
    if (endpoint==='/posts'&&!opts.method) return posts;
    if (/\/posts\?type=K-Drama/.test(endpoint)) return posts.filter(function(p){return p.dramaType==='K-Drama';});
    if (/\/posts\?type=C-Drama/.test(endpoint)) return posts.filter(function(p){return p.dramaType==='C-Drama';});
    if (endpoint==='/posts/following') return posts.filter(function(p){return admin.following.indexOf(p.author._id)>-1;});
    if (endpoint==='/posts'&&opts.method==='POST') {
      var cnt='',img='',vid='',dTitle='',dType='',rat=0,spl=false;
      if(opts.body instanceof FormData){
        cnt=opts.body.get('content')||'';
        dTitle=opts.body.get('dramaTitle')||'';
        dType=opts.body.get('dramaType')||'';
        rat=parseInt(opts.body.get('rating'))||0;
        spl=opts.body.get('spoiler')==='true';
        var fi=opts.body.get('image'), fv=opts.body.get('video');
        if(fi&&fi.size) img=URL.createObjectURL(fi);
        if(fv&&fv.size) vid=URL.createObjectURL(fv);
      } else {
        var b=JSON.parse(opts.body); cnt=b.content; dTitle=b.dramaTitle||''; dType=b.dramaType||''; rat=b.rating||0; spl=b.spoiler||false;
      }
      var np={_id:'p'+Date.now(),author:admin,content:cnt,dramaTitle:dTitle,dramaType:dType,rating:rat,spoiler:spl,
        image:img,video:vid,likes:[],dislikes:[],commentCount:0,isFakeDetected:detectFake(cnt,rat),createdAt:new Date().toISOString()};
      posts.unshift(np); return np;
    }
    if (/\/posts\/hashtag\/(\w+)/.test(endpoint)) {
      var tag=endpoint.split('/hashtag/')[1];
      return posts.filter(function(p){return p.content.toLowerCase().indexOf('#'+tag.toLowerCase())>-1;});
    }
    if (/\/posts\/trending\/hashtags/.test(endpoint)) return [];
    if (/\/posts\/([^\/]+)\/like/.test(endpoint)&&!(/dislike/.test(endpoint))) {
      var pid=endpoint.split('/')[2];
      var p=posts.find(function(x){return x._id===pid;}); if(!p) return {};
      var ui=p.likes.indexOf('u_admin');
      if(ui>-1) p.likes.splice(ui,1); else {p.likes.push('u_admin'); var di=p.dislikes.indexOf('u_admin'); if(di>-1) p.dislikes.splice(di,1);}
      return p;
    }
    if (/\/posts\/([^\/]+)\/dislike/.test(endpoint)) {
      var pid2=endpoint.split('/')[2];
      var p2=posts.find(function(x){return x._id===pid2;}); if(!p2) return {};
      var di2=p2.dislikes.indexOf('u_admin');
      if(di2>-1) p2.dislikes.splice(di2,1); else {p2.dislikes.push('u_admin'); var li2=p2.likes.indexOf('u_admin'); if(li2>-1) p2.likes.splice(li2,1);}
      return p2;
    }
    if (/\/posts\/([^\/]+)\/comments$/.test(endpoint)&&!opts.method) {
      return [{_id:'c1',author:users[1],content:'Same! I cried so much!',likes:[]},{_id:'c2',author:users[2],content:'Adding to my list!',likes:[]}];
    }
    if (/\/posts\/([^\/]+)\/comments$/.test(endpoint)&&opts.method==='POST') {
      var pid3=endpoint.split('/')[2];
      var p3=posts.find(function(x){return x._id===pid3;});
      if(p3) p3.commentCount=(p3.commentCount||0)+1;
      return {};
    }
    if (/\/posts\/([^\/]+)$/.test(endpoint)&&opts.method==='PUT') {
      var pid4=endpoint.split('/')[2];
      var b2=JSON.parse(opts.body);
      var p4=posts.find(function(x){return x._id===pid4;});
      if(p4) p4.content=b2.content;
      return p4||{};
    }
    if (/\/posts\/([^\/]+)$/.test(endpoint)&&opts.method==='DELETE') {
      var pid5=endpoint.split('/')[2];
      var idx=posts.findIndex(function(x){return x._id===pid5;});
      if(idx>-1) posts.splice(idx,1);
      return {};
    }
    if (/\/comments\/([^\/]+)\/like/.test(endpoint)) return {likes:['u_admin']};
    if (endpoint==='/users/suggested') return users.filter(function(u){return u._id!=='u_admin';});
    if (/\/users\/search/.test(endpoint)) {
      var q=decodeURIComponent(endpoint.split('q=')[1]||'').toLowerCase();
      return users.filter(function(u){return u.name.toLowerCase().indexOf(q)>-1||u.username.indexOf(q)>-1;});
    }
    if (/\/users\/([^\/]+)\/posts/.test(endpoint)) {
      var uid=endpoint.split('/')[2];
      return posts.filter(function(p){return p.author._id===uid;});
    }
    if (/\/users\/([^\/]+)\/follow/.test(endpoint)&&opts.method==='PUT') {
      var fid=endpoint.split('/')[2];
      if (fid==='u_admin') return admin;
      var u=users.find(function(x){return x._id===fid;});
      if(!u) return {};
      var fi2=u.followers.indexOf('u_admin');
      if(fi2>-1) u.followers.splice(fi2,1); else u.followers.push('u_admin');
      return u;
    }
    if (/\/users\/([^\/]+)\/report/.test(endpoint)&&opts.method==='POST') {
      var rb=JSON.parse(opts.body);
      reports.push({_id:'r'+Date.now(),reason:rb.reason,details:rb.details,createdAt:new Date().toISOString()});
      return {};
    }
    if (/\/users\/([^\/]+)$/.test(endpoint)) {
      var sid=endpoint.split('/')[2];
      return users.find(function(u){return u._id===sid;})||admin;
    }
    if (endpoint==='/admin/users') return users;
    if (endpoint==='/admin/reports') return reports;
    if (/\/admin\/users\/([^\/]+)\/ban/.test(endpoint)&&opts.method==='PUT') {
      var bid=endpoint.split('/')[3];
      var bu=users.find(function(u){return u._id===bid;});
      if(bu) bu.banned=!bu.banned;
      return bu||{};
    }
    if (/\/admin\/users\/([^\/]+)$/.test(endpoint)&&opts.method==='DELETE') {
      var duid=endpoint.split('/')[3];
      var dui=users.findIndex(function(u){return u._id===duid;});
      if(dui>-1) users.splice(dui,1);
      return {};
    }
    if (/\/admin\/reports\/([^\/]+)$/.test(endpoint)&&opts.method==='DELETE') {
      var rid=endpoint.split('/')[3];
      var ri=reports.findIndex(function(r){return r._id===rid;});
      if(ri>-1) reports.splice(ri,1);
      return {};
    }
    if (endpoint==='/notifications') return state.notifications;
    if (endpoint==='/notifications/unread-count') return {count:state.unreadCount};
    if (/\/notifications\/mark-all-read/.test(endpoint)) return {};
    return {};
  };

  if (!state.currentUser) {
    state.currentUser = admin;
    state.token = 'demo';
    localStorage.setItem('ds_token','demo');
    localStorage.setItem('ds_user',JSON.stringify(admin));
  }
  if (!skipBoot) bootApp();
  updateNotifBadge();
  showToast('Demo mode — explore DramaSphere! 🌸','success');
}
