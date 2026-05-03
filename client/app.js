const authSection = document.getElementById('authSection');
const dashboardSection = document.getElementById('dashboardSection');
const authTitle = document.getElementById('authTitle');
const authForm = document.getElementById('authForm');
const nameGroup = document.getElementById('nameGroup');
const toggleAuthBtn = document.getElementById('toggleAuthBtn');
const toggleMessage = document.getElementById('toggleMessage');
const authError = document.getElementById('authError');
const logoutBtn = document.getElementById('logoutBtn');
const projectCount = document.getElementById('projectCount');
const taskCount = document.getElementById('taskCount');
const overdueCount = document.getElementById('overdueCount');
const projectList = document.getElementById('projectList');
const taskList = document.getElementById('taskList');
const newProjectBtn = document.getElementById('newProjectBtn');
const newTaskBtn = document.getElementById('newTaskBtn');
const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const modalForm = document.getElementById('modalForm');
const cancelModal = document.getElementById('cancelModal');
const submitModal = document.getElementById('submitModal');
const modalError = document.getElementById('modalError');

let isSignup = false;
let authToken = localStorage.getItem('ttm_token');
let currentUser = null;
let projects = [];
let tasks = [];

function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return fetch(path, { headers, ...options }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw data;
    return data;
  });
}

function showLogin() {
  authSection.classList.remove('hidden');
  dashboardSection.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  authTitle.textContent = 'Login';
  nameGroup.classList.add('hidden');
  toggleMessage.textContent = 'New here?';
  toggleAuthBtn.textContent = 'Create an account';
  submitModal.disabled = false;
}

function showSignup() {
  authSection.classList.remove('hidden');
  dashboardSection.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  authTitle.textContent = 'Signup';
  nameGroup.classList.remove('hidden');
  toggleMessage.textContent = 'Already have an account?';
  toggleAuthBtn.textContent = 'Login';
}

function showDashboard() {
  authSection.classList.add('hidden');
  dashboardSection.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
}

function setAuthToken(token) {
  authToken = token;
  localStorage.setItem('ttm_token', token);
}

function clearAuth() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('ttm_token');
}

async function refreshData() {
  try {
    const [dashboard, projectsRes, tasksRes] = await Promise.all([
      api('/api/dashboard'),
      api('/api/projects'),
      api('/api/tasks')
    ]);
    projectCount.textContent = dashboard.projects;
    taskCount.textContent = dashboard.tasks;
    overdueCount.textContent = dashboard.overdue;
    projects = projectsRes.projects;
    tasks = tasksRes.tasks;
    renderProjects();
    renderTasks();
    showDashboard();
  } catch (err) {
    clearAuth();
    showLogin();
  }
}

function renderProjects() {
  projectList.innerHTML = projects
    .map(
      (project) => `
      <div class="item-card">
        <strong>${project.name}</strong>
        <div class="item-meta">
          <span>${project.role.toUpperCase()}</span>
          <span>${project.description || 'No description'}</span>
        </div>
      </div>
    `
    )
    .join('') || '<p>No projects yet.</p>';
}

function renderTasks() {
  taskList.innerHTML = tasks
    .map((task) => {
      const due = task.due_date ? new Date(task.due_date).toLocaleDateString() : 'No due date';
      return `
      <div class="item-card">
        <strong>${task.title}</strong>
        <div class="item-meta">
          <span>${task.project_name}</span>
          <span>Status: ${task.status}</span>
          <span>Due: ${due}</span>
          <span>Assignee: ${task.assignee_name || 'Unassigned'}</span>
        </div>
        <p>${task.description || ''}</p>
      </div>
    `;
    })
    .join('') || '<p>No tasks yet.</p>';
}

function openModal(title, fields, onSubmit) {
  modalTitle.textContent = title;
  modalError.textContent = '';
  modalForm.innerHTML = '';

  fields.forEach(({ label, id, type = 'text', placeholder = '', options = [] }) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'form-group';
    const labelEl = document.createElement('label');
    labelEl.htmlFor = id;
    labelEl.textContent = label;

    let input;
    if (options.length) {
      input = document.createElement('select');
      input.id = id;
      options.forEach((option) => {
        const opt = document.createElement('option');
        opt.value = option.value;
        opt.textContent = option.label;
        input.appendChild(opt);
      });
    } else {
      input = document.createElement('input');
      input.type = type;
      input.id = id;
      input.placeholder = placeholder;
    }

    wrapper.appendChild(labelEl);
    wrapper.appendChild(input);
    modalForm.appendChild(wrapper);
  });

  modalBackdrop.classList.remove('hidden');
  submitModal.onclick = async (event) => {
    event.preventDefault();
    const values = {};
    fields.forEach((field) => {
      values[field.id] = document.getElementById(field.id).value.trim();
    });
    try {
      await onSubmit(values);
      closeModal();
    } catch (err) {
      modalError.textContent = err.error || 'Unable to save. Try again.';
    }
  };
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
}

authForm.onsubmit = async (event) => {
  event.preventDefault();
  authError.textContent = '';
  const name = document.getElementById('nameInput').value.trim();
  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value.trim();

  try {
    const path = isSignup ? '/api/auth/signup' : '/api/auth/login';
    const payload = isSignup ? { name, email, password } : { email, password };
    const data = await api(path, { method: 'POST', body: JSON.stringify(payload) });
    setAuthToken(data.token);
    currentUser = data.user;
    await refreshData();
  } catch (err) {
    authError.textContent = err.error || 'Authentication failed';
  }
};

toggleAuthBtn.onclick = () => {
  isSignup = !isSignup;
  if (isSignup) showSignup(); else showLogin();
};

logoutBtn.onclick = () => {
  clearAuth();
  showLogin();
};

newProjectBtn.onclick = () => {
  openModal('Create Project', [
    { label: 'Project Name', id: 'projectName', placeholder: 'Team website redesign' },
    { label: 'Description', id: 'projectDescription', placeholder: 'Describe the project' }
  ], async ({ projectName, projectDescription }) => {
    if (!projectName) throw { error: 'Project name is required' };
    await api('/api/projects', { method: 'POST', body: JSON.stringify({ name: projectName, description: projectDescription }) });
    await refreshData();
  });
};

newTaskBtn.onclick = async () => {
  if (!projects.length) return alert('Create a project first.');

  const fields = [
    { label: 'Task Title', id: 'taskTitle', placeholder: 'Write a task title' },
    { label: 'Description', id: 'taskDescription', placeholder: 'Task details' },
    {
      label: 'Project',
      id: 'taskProject',
      options: projects.map((project) => ({ value: project.id, label: project.name }))
    },
    { label: 'Due Date', id: 'taskDueDate', type: 'date' }
  ];

  openModal('Create Task', fields, async ({ taskTitle, taskDescription, taskProject, taskDueDate }) => {
    if (!taskTitle || !taskProject) throw { error: 'Title and project are required' };
    await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: taskTitle, description: taskDescription, project_id: Number(taskProject), due_date: taskDueDate || null })
    });
    await refreshData();
  });
};

cancelModal.onclick = (event) => {
  event.preventDefault();
  closeModal();
};

window.addEventListener('DOMContentLoaded', async () => {
  if (authToken) {
    try {
      await refreshData();
      return;
    } catch (err) {
      clearAuth();
    }
  }
  showLogin();
});
