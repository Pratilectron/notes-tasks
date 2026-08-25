/**
 * Notes & Tasks OS - Core Application Logic
 * Powered by Alpine.js and Quill.js
 */

window.notesTasksApp = function () {
    return {
        // Theme and Visual State
        currentTheme: 'vercel-dark', // 'vercel-light', 'vercel-dark', 'system24'
        isDark: true,
        searchQuery: '',
        sidebarOpen: true,
        viewMode: 'board', // 'board' or 'notes' for responsive mobile layout
        sidebarMobileOpen: false,
        screenWidth: typeof window !== 'undefined' ? window.innerWidth : 1024,
        isMobile: typeof window !== 'undefined' ? window.innerWidth < 768 : false,

        // Custom System24 Phosphor Color Engine
        system24Config: {
            color1: '#39ff14',
            color2: '#00f0ff',
            isGradient: false,
            preset: 'matrix'
        },

        // Database / Store
        workspaces: [],
        tasks: [],
        notes: [],

        // Split Pane & Note Filters
        notesFilterTab: 'all',
        notesWidth: 384,
        isResizing: false,

        // Active Selection Identifiers
        activeWorkspaceId: null,
        activeNoteId: null,
        editingTaskId: null,

        // Drag and Drop Task State
        draggedTaskId: null,
        draggedOverGroupId: null,
        draggedOverTaskId: null,
        draggedOverTaskPosition: 'below',

        // Form inputs and temporary editing states
        isLoadingData: false,
        newWorkspaceName: '',
        newWorkspaceIcon: '💼',
        newWorkspaceColor: '#0070f3',
        showWorkspaceModal: false,
        showCleanupModal: false,
        cleanupOptions: {
            local: true,
            remote: false
        },
        workspaceStateHydrated: false,
        workspaceRuntimeInitialized: false,
        globalListenersBound: false,
        syncHeartbeatId: null,
        lastServerVersion: 0,
        syncMetaRequestInFlight: false,
        cloudStateRequestInFlight: false,
        realtimeSocket: null,
        realtimeConnected: false,
        realtimeConnecting: false,
        realtimeReconnectTimer: null,
        realtimeTokenRefreshTimer: null,
        realtimeWsUrl: '',
        realtimeToken: '',
        realtimeFailCount: 0,
        realtimePollingOnly: false,
        realtimeMaxReconnectAttempts: 4,
        realtimeTabId: (typeof crypto !== 'undefined' && crypto.randomUUID)
            ? crypto.randomUUID()
            : ('tab-' + Date.now() + '-' + Math.random().toString(16).slice(2)),
        cloudSaveTimer: null,
        cloudSaveInFlight: false,
        pendingCloudPayload: null,
        lastLocalEditAt: 0,
        cloudSaveDebounceMs: 450,
        noteQuillInstance: null,
        noteEditorApplyingRemote: false,
        noteEditorSyncedSignature: '',
        taskQuillInstance: null,
        taskEditorApplyingRemote: false,
        taskEditorSyncedSignature: '',
        editingWorkspaceId: null,

        newTaskTitle: {},
        newTaskPriority: 'medium',
        newTaskDueDate: '',

        newGroupName: '',
        showAddGroupInline: false,
        showOnboardingModal: false,
        onboardingStep: 0,
        onboardingMode: 'first-time', // 'first-time' | 'manual'
        onboardingSlides: [
            {
                icon: '🧭',
                title: 'Welcome to Notes & Tasks OS',
                description: 'You are in a secure workspace shell designed for tasks, documents, and multi-board planning.'
            },
            {
                icon: '⚡',
                title: 'Built For Fast Flow',
                description: 'Create workspaces, move cards across columns, and edit rich notes with instant local + cloud sync.'
            },
            {
                icon: '🧪',
                title: 'Choose Your Starting Mode',
                description: 'Start blank for a clean slate, or load guided sample data to explore the full system instantly.'
            }
        ],

        // Secure Authentication & Directory Sync State
        auth: {
            ready: false,
            isAuthenticated: false,
            username: null,
            email: null,
            role: 'user',
            canBootstrapSuperadmin: false,
            activeTab: 'login',
            isLoading: false,
            errorMessage: '',
            inputs: {
                username: '',
                email: '',
                password: '',
                identity: '',
                code: ''
            },
            verifyUsername: '',
            verifyReason: 'register'
        },

        toasts: [],
        trustedDeviceStoreKey: 'notes_os_trusted_devices',
        showAccountModal: false,
        accountTab: 'profile', // profile | security | admin
        profileForm: {
            username: '',
            email: '',
            currentPassword: ''
        },
        passwordForm: {
            currentPassword: '',
            newPassword: '',
            confirmPassword: ''
        },
        accountBusy: false,
        adminUsers: [],
        adminListLoading: false,
        adminListTotal: 0,
        adminListHasMore: false,
        adminListOffset: 0,
        adminListLimit: 25,
        adminFilters: {
            search: '',
            role: 'all',
            status: 'all',
            verified: 'all',
            sort: 'username_asc'
        },
        adminCreateForm: {
            username: '',
            email: '',
            password: '',
            role: 'user'
        },
        adminEditForm: {
            targetUsername: '',
            username: '',
            email: '',
            role: 'user',
            emailVerified: true,
            resetTrustedDevices: false
        },
        adminResetPasswordForm: {
            targetUsername: '',
            newPassword: ''
        },
        storageConfigBusy: false,
        superadminSidebarOpen: true,
        performanceMetrics: {
            loadMs: 0,
            memoryMB: 0,
            domNodes: 0,
            resourceCount: 0,
            lastUpdated: '—'
        },
        storageConfigStatus: {
            driver: 'sqlite',
            mysql: {
                host: '127.0.0.1',
                port: 3306,
                database: '',
                username: '',
                password: '',
                charset: 'utf8mb4'
            }
        },
        storageConfigDraft: {
            driver: 'sqlite',
            mysql: {
                host: '127.0.0.1',
                port: 3306,
                database: '',
                username: '',
                password: '',
                charset: 'utf8mb4'
            }
        },
        auditLogs: [],
        auditLogFilters: {
            search: '',
            level: 'all',
            action: '',
            username: '',
            limit: 100
        },

        // Context Menus
        contextMenu: {
            show: false,
            x: 0,
            y: 0,
            type: '',
            targetId: null,
            targetExtra: null
        },

        // Templates & Presets Store
        workspaceTemplates: [
            {
                name: "Developer Sprint Board",
                icon: "💻",
                color: "#1d4ed8",
                description: "Perfect for code planning, backlog triage, active sprints, QA, and retro notes.",
                groups: [
                    { id: "dev-backlog", name: "Backlog & Bug List", color: "#64748b" },
                    { id: "dev-sprint", name: "Active Sprint Tasks", color: "#3b82f6" },
                    { id: "dev-qa", name: "QA & Code Review", color: "#8b5cf6" },
                    { id: "dev-done", name: "Shipped & Live 🚀", color: "#10b981" }
                ],
                tasks: [
                    { title: "Write unit tests for authentication helpers", priority: "high", dueDate: "", groupId: "dev-sprint", description: "<p>Aim for > 85% test coverage.</p>" },
                    { title: "Optimize Webpack bundling limits", priority: "medium", dueDate: "", groupId: "dev-backlog", description: "<p>Split code blocks into lazy loaders.</p>" },
                    { title: "Fix cross-site boundary cookie leaks", priority: "urgent", dueDate: "", groupId: "dev-sprint", description: "<p>Ensure Secure; SameSite=Lax flags are locked.</p>" }
                ],
                notes: [
                    { title: "SRE Protocol Guidelines", content: "Always deploy to production in off-peak hours. Verify scanline logs ahead of syncs.", isPinned: true }
                ]
            },
            {
                name: "Creative Design & Planner",
                icon: "🎨",
                color: "#f43f5e",
                description: "Keep creative boards, social drafts, articles and design systems curated.",
                groups: [
                    { id: "c-mood", name: "Brainstorm & Ideas", color: "#fbbf24" },
                    { id: "c-wire", name: "Drafting Assets", color: "#f43f5e" },
                    { id: "c-vetted", name: "Published Content", color: "#10b981" }
                ],
                tasks: [
                    { title: "Figma wireframe of high-contrast dark state", priority: "high", dueDate: "", groupId: "c-mood", description: "<p>Refer to system24 monospace grids.</p>" },
                    { title: "Draft newsletter blog on low latency UI benefits", priority: "medium", dueDate: "", groupId: "c-wire", description: "<p>Include performance logs and Alpine comparisons.</p>" }
                ],
                notes: [
                    { title: "Color Theory Inspiration", content: "Slight borders coupled with custom user gradient presets work miracles.", isPinned: false }
                ]
            },
            {
                name: "Academic & Thesis Track",
                icon: "📚",
                color: "#8b5cf6",
                description: "Structure research, citation checklists, textbook syllabus review, and targets.",
                groups: [
                    { id: "a-syllabus", name: "Required Readings", color: "#a78bfa" },
                    { id: "a-tasks", name: "Homework & Thesis", color: "#ef4444" },
                    { id: "a-done", name: "Completed Milestones", color: "#10b981" }
                ],
                tasks: [
                    { title: "Draft Abstract section for HCI critique paper", priority: "urgent", dueDate: "", groupId: "a-tasks", description: "<p>Target counts around 300 words max.</p>" },
                    { title: "Read Distributed Systems Chapter 12: Consensus", priority: "medium", dueDate: "", groupId: "a-syllabus", description: "" }
                ],
                notes: [
                    { title: "Research Bibliography Logs", content: "1. Lamport (1978) - Time, Clocks and Ordering\n2. Vercel System Vitals (2025)", isPinned: true }
                ]
            }
        ],

        // computed properties
        get activeWorkspace() {
            return this.workspaces.find(w => w.id === this.activeWorkspaceId) || this.workspaces[0];
        },

        get activeNote() {
            if (!this.activeNoteId) return null;
            return this.notes.find(n => n.id === this.activeNoteId) || null;
        },

        get activeNoteRemoteSignature() {
            const note = this.activeNote;
            if (!note) return '';
            return `${note.id}|${note.lastEdited || ''}|${(note.content || '').length}|${note.title || ''}`;
        },

        get activeNoteWorkspaceGroups() {
            const note = this.activeNote;
            if (!note?.workspaceId) return [];
            const ws = this.workspaces.find(w => w.id === note.workspaceId);
            return ws?.groups || [];
        },

        get editingTaskRemoteSignature() {
            const task = this.editingTask;
            if (!task) return '';
            return `${task.id}|${task.updatedAt || ''}|${(task.description || '').length}|${task.title || ''}`;
        },

        getNoteSyncSignature(note) {
            if (!note) return '';
            return `${note.id}|${note.lastEdited || ''}|${(note.content || '').length}|${note.title || ''}`;
        },

        getTaskSyncSignature(task) {
            if (!task) return '';
            return `${task.id}|${task.updatedAt || ''}|${(task.description || '').length}|${task.title || ''}`;
        },

        readQuillHtml(quill) {
            if (!quill) return '';
            return typeof quill.getSemanticHTML === 'function'
                ? quill.getSemanticHTML()
                : quill.root.innerHTML;
        },

        writeQuillHtml(quill, html) {
            if (!quill) return;
            if (html) {
                quill.clipboard.dangerouslyPasteHTML(html);
            } else {
                quill.setText('');
            }
        },

        destroyNoteQuill() {
            if (this.noteQuillInstance) {
                this.noteQuillInstance.off('text-change');
                this.noteQuillInstance = null;
            }
        },

        destroyTaskQuill() {
            if (this.taskQuillInstance) {
                this.taskQuillInstance.off('text-change');
                this.taskQuillInstance = null;
            }
        },

        syncActiveNoteEditorFromState(force = false) {
            if (!this.activeNoteId || !this.noteQuillInstance) return;

            const recentlyEditing = (Date.now() - this.lastLocalEditAt) < 1200;
            if (recentlyEditing && !force) return;

            const note = this.notes.find(n => n.id === this.activeNoteId);
            if (!note) return;

            const signature = this.getNoteSyncSignature(note);
            if (!force && signature === this.noteEditorSyncedSignature) return;

            const selection = this.noteQuillInstance.getSelection();
            this.noteEditorApplyingRemote = true;
            this.writeQuillHtml(this.noteQuillInstance, note.content || '');
            this.noteEditorApplyingRemote = false;
            this.noteEditorSyncedSignature = signature;

            if (selection) {
                this.noteQuillInstance.setSelection(selection);
            }
        },

        syncActiveTaskEditorFromState(force = false) {
            if (!this.editingTaskId || !this.taskQuillInstance) return;

            const recentlyEditing = (Date.now() - this.lastLocalEditAt) < 1200;
            if (recentlyEditing && !force) return;

            const task = this.tasks.find(t => t.id === this.editingTaskId);
            if (!task) return;

            const signature = this.getTaskSyncSignature(task);
            if (!force && signature === this.taskEditorSyncedSignature) return;

            const selection = this.taskQuillInstance.getSelection();
            this.taskEditorApplyingRemote = true;
            this.writeQuillHtml(this.taskQuillInstance, task.description || '');
            this.taskEditorApplyingRemote = false;
            this.taskEditorSyncedSignature = signature;

            if (selection) {
                this.taskQuillInstance.setSelection(selection);
            }
        },

        syncAllRichTextEditors(force = false) {
            this.syncActiveNoteEditorFromState(force);
            this.syncActiveTaskEditorFromState(force);
        },

        mountNoteEditor(noteId, attempt = 0) {
            this.$nextTick(() => {
                const container = document.getElementById('note-rt-editor-mount');
                if (!noteId) {
                    this.destroyNoteQuill();
                    return;
                }
                if (!container) {
                    if (attempt < 8) {
                        this.mountNoteEditor(noteId, attempt + 1);
                    }
                    return;
                }

                this.destroyNoteQuill();
                container.innerHTML = '';
                const editorDiv = document.createElement('div');
                editorDiv.className = 'flex-1 overflow-y-auto min-h-[280px] border-none text-xs theme-text-sub';
                container.appendChild(editorDiv);

                this.noteQuillInstance = new Quill(editorDiv, {
                    theme: 'snow',
                    placeholder: 'Capture workspace notes, markdown, requirements...',
                    modules: {
                        toolbar: [
                            ['bold', 'italic', 'underline', 'strike'],
                            ['blockquote', 'code-block'],
                            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                            ['clean']
                        ]
                    }
                });

                const note = this.notes.find(n => n.id === noteId);
                if (note) {
                    this.noteEditorApplyingRemote = true;
                    this.writeQuillHtml(this.noteQuillInstance, note.content || '');
                    this.noteEditorApplyingRemote = false;
                    this.noteEditorSyncedSignature = this.getNoteSyncSignature(note);
                }

                this.noteQuillInstance.on('text-change', () => {
                    if (this.noteEditorApplyingRemote || this.isLoadingData) return;
                    const updatedNote = this.notes.find(n => n.id === this.activeNoteId);
                    if (!updatedNote) return;

                    this.lastLocalEditAt = Date.now();
                    updatedNote.content = this.readQuillHtml(this.noteQuillInstance);
                    updatedNote.lastEdited = new Date().toISOString();
                    this.noteEditorSyncedSignature = this.getNoteSyncSignature(updatedNote);
                    this.saveData();
                });
            });
        },

        mountTaskEditor(taskId, attempt = 0) {
            this.$nextTick(() => {
                const container = document.getElementById('task-rt-editor');
                if (!taskId) {
                    this.destroyTaskQuill();
                    if (container) container.innerHTML = '';
                    return;
                }
                if (!container) {
                    if (attempt < 8) {
                        this.mountTaskEditor(taskId, attempt + 1);
                    }
                    return;
                }

                this.destroyTaskQuill();
                container.innerHTML = '';
                const editorDiv = document.createElement('div');
                editorDiv.style.minHeight = '140px';
                container.appendChild(editorDiv);

                this.taskQuillInstance = new Quill(editorDiv, {
                    theme: 'snow',
                    placeholder: 'Add detailed task description...',
                    modules: {
                        toolbar: [
                            ['bold', 'italic', 'underline'],
                            ['blockquote', 'code-block'],
                            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                            ['clean']
                        ]
                    }
                });

                const task = this.tasks.find(t => t.id === taskId);
                if (task) {
                    this.taskEditorApplyingRemote = true;
                    this.writeQuillHtml(this.taskQuillInstance, task.description || '');
                    this.taskEditorApplyingRemote = false;
                    this.taskEditorSyncedSignature = this.getTaskSyncSignature(task);
                }

                this.taskQuillInstance.on('text-change', () => {
                    if (this.taskEditorApplyingRemote || this.isLoadingData) return;
                    const updatedTask = this.tasks.find(t => t.id === this.editingTaskId);
                    if (!updatedTask) return;

                    this.lastLocalEditAt = Date.now();
                    updatedTask.description = this.readQuillHtml(this.taskQuillInstance);
                    updatedTask.updatedAt = new Date().toISOString();
                    this.taskEditorSyncedSignature = this.getTaskSyncSignature(updatedTask);
                    this.saveData();
                });
            });
        },

        get editingTask() {
            return this.tasks.find(t => t.id === this.editingTaskId);
        },

        // Smart dynamic productivity suggestions
        get smartSuggestions() {
            const suggestions = [];

            const urgentNoDue = this.tasks.filter(t => t.workspaceId === this.activeWorkspaceId && t.priority === 'urgent' && !t.done);
            if (urgentNoDue.length > 0) {
                suggestions.push({
                    id: 'sug-priority',
                    icon: '🔥',
                    title: 'Sprint Urgency Lock',
                    description: `Focus on: "${urgentNoDue[0].title.slice(0, 40)}..."`,
                    actionText: 'Open details',
                    execute: () => { this.editingTaskId = urgentNoDue[0].id; }
                });
            }

            const doneTasks = this.tasks.filter(t => t.workspaceId === this.activeWorkspaceId && t.done);
            if (doneTasks.length > 2) {
                suggestions.push({
                    id: 'sug-clear',
                    icon: '🧹',
                    title: 'Archive Housekeeping',
                    description: `Sweep ${doneTasks.length} completed tasks from active columns to declutter.`,
                    actionText: 'Sweep done',
                    execute: () => {
                        this.tasks = this.tasks.filter(t => !(t.workspaceId === this.activeWorkspaceId && t.done));
                        this.saveData();
                        this.triggerToast('Pipeline Purged', 'Cleaned up completed tasks.');
                    }
                });
            }

            const textNotes = this.notes.filter(n => n.workspaceId === this.activeWorkspaceId);
            if (textNotes.length === 0) {
                suggestions.push({
                    id: 'sug-note',
                    icon: '📝',
                    title: 'Empty Knowledge Base',
                    description: 'Inject a Sprint RETRO dynamic document to capture design parameters.',
                    actionText: 'Insert Notes Template',
                    execute: () => {
                        const newNote = {
                            id: Date.now(),
                            workspaceId: this.activeWorkspaceId,
                            title: 'Retro & Architecture Logs',
                            content: '<h2>Project Retrospective</h2><ul><li><strong>Wins</strong>: File separation, context menus, custom terminal, Quill implementation.</li><li><strong>Bottlenecks</strong>: Static structures.</li></ul>',
                            isPinned: true,
                            lastEdited: new Date().toISOString()
                        };
                        this.notes.unshift(newNote);
                        this.activeNoteId = newNote.id;
                        this.saveData();
                        this.triggerToast('Note Seeded', 'Created structured doc.');
                    }
                });
            }

            if (this.workspaces.length < 3) {
                suggestions.push({
                    id: 'sug-preset',
                    icon: '🤖',
                    title: 'Template Generator',
                    description: 'Instantiate a pre-made Developer Sprint workspace with groups and logs.',
                    actionText: 'Launch preset',
                    execute: () => {
                        this.importTemplateWorkspace(this.workspaceTemplates[0]);
                    }
                });
            }

            if (suggestions.length === 0) {
                suggestions.push({
                    id: 'sug-stats',
                    icon: '🏆',
                    title: 'Optimal Productivity',
                    description: 'Your boards are beautifully clean. Create some tasks or make notes.',
                    actionText: 'Build task',
                    execute: () => {
                        const firstGroup = this.activeWorkspace?.groups[0];
                        if (firstGroup) {
                            this.newTaskTitle[firstGroup.id] = "Super clean workspace task";
                            this.addTask(firstGroup.id);
                        }
                    }
                });
            }

            return suggestions;
        },

        // Initialization
        async initApp() {
            this.isLoadingData = true;
            this.closeTransientUi();

            this.updateResponsiveState();
            window.addEventListener('resize', () => {
                this.updateResponsiveState();
            });
            this.bindGlobalListeners();

            const savedTheme = localStorage.getItem('notes_os_theme');
            if (savedTheme) {
                this.currentTheme = savedTheme;
                this.isDark = savedTheme !== 'vercel-light';
            } else {
                this.currentTheme = 'vercel-dark';
                this.isDark = true;
            }

            const savedSys24 = localStorage.getItem('notes_os_sys24');
            if (savedSys24) {
                try {
                    this.system24Config = JSON.parse(savedSys24);
                } catch (e) { }
            }
            this.applyThemeClass();

            this.$watch('currentTheme', (theme) => {
                localStorage.setItem('notes_os_theme', theme);
                this.isDark = theme !== 'vercel-light';
                this.applyThemeClass();
                this.triggerToast('Theme Updated', `Switched to ${theme.split('-').join(' ')} theme.`);
            });

            this.$watch('system24Config', (cfg) => {
                localStorage.setItem('notes_os_sys24', JSON.stringify(cfg));
                if (this.currentTheme === 'system24') {
                    this.applyThemeClass();
                }
            }, { deep: true });

            await this.checkAuthSession();
        },

        bindGlobalListeners() {
            if (this.globalListenersBound) return;

            window.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    this.editingTaskId = null;
                    this.showWorkspaceModal = false;
                    this.showCleanupModal = false;
                    this.closeContextMenu();
                }
            });

            window.addEventListener('pointerdown', (e) => {
                if (!this.contextMenu.show) return;
                if (e.target.closest('.context-menu-container')) return;
                this.closeContextMenu();
            });

            window.addEventListener('resize', () => {
                this.closeContextMenu();
            });

            this.globalListenersBound = true;
        },

        closeContextMenu() {
            this.contextMenu.show = false;
            this.contextMenu.type = '';
            this.contextMenu.targetId = null;
            this.contextMenu.targetExtra = null;
        },

        closeTransientUi() {
            this.editingTaskId = null;
            this.showWorkspaceModal = false;
            this.showCleanupModal = false;
            this.sidebarMobileOpen = false;
            this.showAddGroupInline = false;
            this.closeContextMenu();
        },

        applyIncomingCloudState(parsed, options = {}) {
            if (!parsed || typeof parsed !== 'object') return;

            const preserveActiveEditors = options.preserveActiveEditors !== false;
            const prevActiveNoteId = this.activeNoteId;
            const prevEditingTaskId = this.editingTaskId;
            const recentlyEdited = (Date.now() - this.lastLocalEditAt) < 1200;

            const localNoteSnapshot = (preserveActiveEditors && recentlyEdited && prevActiveNoteId)
                ? this.notes.find(n => n.id === prevActiveNoteId)
                : null;
            const localTaskSnapshot = (preserveActiveEditors && recentlyEdited && prevEditingTaskId)
                ? this.tasks.find(t => t.id === prevEditingTaskId)
                : null;

            this.isLoadingData = true;
            this.workspaces = parsed.workspaces || [];
            this.tasks = parsed.tasks || [];
            this.notes = parsed.notes || [];
            this.notes.forEach(n => {
                if (n.groupId === undefined || n.groupId === null) {
                    n.groupId = '';
                }
            });
            this.activeWorkspaceId = parsed.activeWorkspaceId || null;

            if (localNoteSnapshot) {
                const note = this.notes.find(n => n.id === prevActiveNoteId);
                if (note) {
                    note.content = localNoteSnapshot.content;
                    note.title = localNoteSnapshot.title;
                    note.isPinned = localNoteSnapshot.isPinned;
                    note.lastEdited = localNoteSnapshot.lastEdited;
                }
            }

            if (localTaskSnapshot) {
                const task = this.tasks.find(t => t.id === prevEditingTaskId);
                if (task) {
                    task.description = localTaskSnapshot.description;
                    task.title = localTaskSnapshot.title;
                    task.done = localTaskSnapshot.done;
                    task.priority = localTaskSnapshot.priority;
                    task.dueDate = localTaskSnapshot.dueDate;
                    task.updatedAt = localTaskSnapshot.updatedAt;
                }
            }

            const snapshot = {
                workspaces: this.workspaces,
                tasks: this.tasks,
                notes: this.notes,
                activeWorkspaceId: this.activeWorkspaceId
            };
            localStorage.setItem('notes_os_db', JSON.stringify(snapshot));

            if (prevActiveNoteId && this.notes.some(n => n.id === prevActiveNoteId)) {
                this.activeNoteId = prevActiveNoteId;
            } else {
                this.selectFirstNoteOfWorkspace();
            }

            if (prevEditingTaskId && this.tasks.some(t => t.id === prevEditingTaskId)) {
                this.editingTaskId = prevEditingTaskId;
            }

            this.$nextTick(() => {
                this.isLoadingData = false;
                this.syncAllRichTextEditors(true);
            });
        },

        hasAnyWorkspace() {
            return Array.isArray(this.workspaces) && this.workspaces.length > 0;
        },

        ensureWorkspace(actionLabel = 'This action') {
            if (this.hasAnyWorkspace() && this.activeWorkspace) {
                return true;
            }

            this.contextMenu.show = false;
            this.showAddGroupInline = false;
            this.triggerToast('Workspace Required', `${actionLabel} is blocked until you create a workspace.`);
            this.openNewWorkspaceModal();
            return false;
        },

        toggleAddGroupInline() {
            if (!this.ensureWorkspace('Column creation')) {
                return;
            }
            this.showAddGroupInline = !this.showAddGroupInline;
        },

        getTrustedDeviceStore() {
            try {
                const raw = localStorage.getItem(this.trustedDeviceStoreKey);
                const parsed = raw ? JSON.parse(raw) : {};
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (e) {
                return {};
            }
        },

        saveTrustedDeviceStore(store) {
            localStorage.setItem(this.trustedDeviceStoreKey, JSON.stringify(store));
        },

        getTrustedDeviceToken(identity) {
            if (!identity) return '';
            const store = this.getTrustedDeviceStore();
            return store[String(identity).toLowerCase()] || '';
        },

        storeTrustedDeviceToken(username, email, token) {
            if (!token) return;
            const store = this.getTrustedDeviceStore();
            if (username) {
                store[String(username).toLowerCase()] = token;
            }
            if (email) {
                store[String(email).toLowerCase()] = token;
            }
            this.saveTrustedDeviceStore(store);
        },

        clearTrustedDeviceToken(username, email = null) {
            const store = this.getTrustedDeviceStore();
            if (username) {
                delete store[String(username).toLowerCase()];
            }
            if (email) {
                delete store[String(email).toLowerCase()];
            }
            this.saveTrustedDeviceStore(store);
        },

        async completeAuthenticatedSession(res, toastTitle = 'Access Authorized') {
            this.auth.isAuthenticated = true;
            this.auth.username = res.username;
            this.auth.email = res.email || this.auth.email || null;
            this.auth.role = res.role || this.auth.role || 'user';
            this.auth.canBootstrapSuperadmin = !!res.can_bootstrap_superadmin;
            this.auth.inputs.password = '';
            this.auth.inputs.code = '';

            if (res.device_token) {
                this.storeTrustedDeviceToken(this.auth.username, this.auth.email, res.device_token);
            }

            const hasLocalState = !!localStorage.getItem('notes_os_db');
            this.hydrateLocalWorkspaceState();
            this.triggerToast(toastTitle, res.message || 'Workspace profile is now active and protected.');

            const hasCloudState = await this.getCloudState();
            if (!hasCloudState && !hasLocalState && !this.hasCompletedOnboarding()) {
                this.openOnboarding('first-time');
            }

            this.initializeWorkspaceRuntime();
            this.startRealtimeSync();
        },

        hasAdminAccess() {
            return ['admin', 'superadmin'].includes(this.auth.role || 'user');
        },

        isSuperAdmin() {
            return (this.auth.role || 'user') === 'superadmin' || !!this.auth.canBootstrapSuperadmin;
        },

        async openAccountManager(tab = 'profile') {
            this.showAccountModal = true;
            this.accountTab = tab;
            this.profileForm.currentPassword = '';
            this.passwordForm.currentPassword = '';
            this.passwordForm.newPassword = '';
            this.passwordForm.confirmPassword = '';

            await this.loadProfile();
            if (this.hasAdminAccess()) {
                await this.loadAdminUsers();
            }
            if (this.isSuperAdmin()) {
                await this.loadStorageStatus();
            }
        },

        closeAccountManager() {
            this.showAccountModal = false;
            this.profileForm.currentPassword = '';
            this.passwordForm.currentPassword = '';
            this.passwordForm.newPassword = '';
            this.passwordForm.confirmPassword = '';
        },

        async loadProfile() {
            try {
                const r = await fetch('api.php?action=get_profile', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.error || !res.profile) {
                    this.triggerToast('Profile Load Failed', res.error || 'Could not load profile data.');
                    return;
                }

                this.auth.username = res.profile.username;
                this.auth.email = res.profile.email;
                this.auth.role = res.profile.role || this.auth.role || 'user';
                this.auth.canBootstrapSuperadmin = !!res.profile.can_bootstrap_superadmin;
                this.profileForm.username = res.profile.username;
                this.profileForm.email = res.profile.email;

                if (this.isSuperAdmin()) {
                    await this.loadStorageStatus();
                }
            } catch (e) {
                this.triggerToast('Profile Load Failed', 'Network error while loading profile.');
            }
        },

        async saveProfile() {
            if (!this.profileForm.currentPassword) {
                this.triggerToast('Missing Password', 'Provide current password to confirm profile changes.');
                return;
            }

            this.accountBusy = true;
            try {
                const oldUsername = this.auth.username;
                const oldEmail = this.auth.email;

                const r = await fetch('api.php?action=update_profile', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.profileForm.username,
                        email: this.profileForm.email,
                        current_password: this.profileForm.currentPassword
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Profile Update Failed', res.error);
                    return;
                }

                const newUsername = res.profile?.username || this.profileForm.username;
                const newEmail = res.profile?.email || this.profileForm.email;
                const existingToken = this.getTrustedDeviceToken(oldUsername) || this.getTrustedDeviceToken(oldEmail);
                if (existingToken) {
                    this.clearTrustedDeviceToken(oldUsername, oldEmail);
                    this.storeTrustedDeviceToken(newUsername, newEmail, existingToken);
                }

                this.auth.username = newUsername;
                this.auth.email = newEmail;
                this.auth.role = res.profile?.role || this.auth.role || 'user';
                this.auth.canBootstrapSuperadmin = !!res.profile?.can_bootstrap_superadmin;
                this.profileForm.username = newUsername;
                this.profileForm.email = newEmail;
                this.profileForm.currentPassword = '';
                this.triggerToast('Profile Saved', 'Profile details updated successfully.');
            } catch (e) {
                this.triggerToast('Profile Update Failed', 'Network error while saving profile changes.');
            } finally {
                this.accountBusy = false;
            }
        },

        async submitPasswordChange() {
            if (!this.passwordForm.currentPassword || !this.passwordForm.newPassword || !this.passwordForm.confirmPassword) {
                this.triggerToast('Missing Fields', 'Complete all password fields.');
                return;
            }
            if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
                this.triggerToast('Password Mismatch', 'New password and confirmation must match.');
                return;
            }

            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=change_password', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        current_password: this.passwordForm.currentPassword,
                        new_password: this.passwordForm.newPassword
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Password Change Failed', res.error);
                    return;
                }

                this.clearTrustedDeviceToken(this.auth.username, this.auth.email);
                this.passwordForm.currentPassword = '';
                this.passwordForm.newPassword = '';
                this.passwordForm.confirmPassword = '';
                this.triggerToast('Password Updated', res.message || 'Password changed successfully.');
            } catch (e) {
                this.triggerToast('Password Change Failed', 'Network error while changing password.');
            } finally {
                this.accountBusy = false;
            }
        },

        async loadAdminUsers() {
            if (!this.hasAdminAccess()) return;
            this.adminUsers = [];
            this.adminListOffset = 0;
            this.adminListHasMore = false;
            await this.fetchAdminUsersPage(false);
        },

        async fetchAdminUsersPage(append = false) {
            if (!this.hasAdminAccess()) return;
            if (this.adminListLoading) return;

            this.adminListLoading = true;
            try {
                const params = new URLSearchParams({
                    search: (this.adminFilters.search || '').trim(),
                    role: this.adminFilters.role || 'all',
                    status: this.adminFilters.status || 'all',
                    verified: this.adminFilters.verified || 'all',
                    sort: this.adminFilters.sort || 'username_asc',
                    limit: String(this.adminListLimit),
                    offset: String(append ? this.adminListOffset : 0)
                });

                const r = await fetch(`api.php?action=admin_list_users&${params.toString()}`, {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Admin Load Failed', res.error);
                    return;
                }

                const nextUsers = res.users || [];
                this.adminUsers = append ? [...this.adminUsers, ...nextUsers] : nextUsers;
                this.adminListTotal = Number(res.total || this.adminUsers.length || 0);
                this.adminListOffset = Number(res.next_offset || this.adminUsers.length || 0);
                this.adminListHasMore = !!res.has_more;
            } catch (e) {
                this.triggerToast('Admin Load Failed', 'Network error while loading users.');
            } finally {
                this.adminListLoading = false;
            }
        },

        async loadMoreAdminUsers() {
            if (!this.adminListHasMore) return;
            await this.fetchAdminUsersPage(true);
        },

        async applyAdminFilters() {
            await this.loadAdminUsers();
        },

        async resetAdminFilters() {
            this.adminFilters = {
                search: '',
                role: 'all',
                status: 'all',
                verified: 'all',
                sort: 'username_asc'
            };
            await this.loadAdminUsers();
        },

        getAdminStatusLabel(user) {
            if (!user) return 'unknown';
            if (user.suspended) return 'suspended';
            if (user.email_verified) return 'active';
            return 'pending verification';
        },

        startEditUser(user) {
            this.adminEditForm.targetUsername = user.username;
            this.adminEditForm.username = user.username;
            this.adminEditForm.email = user.email;
            this.adminEditForm.role = user.role;
            this.adminEditForm.emailVerified = !!user.email_verified;
            this.adminEditForm.resetTrustedDevices = false;
        },

        async adminCreateUser() {
            if (!this.hasAdminAccess()) return;
            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_create_user', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(this.adminCreateForm)
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Create User Failed', res.error);
                    return;
                }

                this.adminCreateForm = { username: '', email: '', password: '', role: 'user' };
                this.triggerToast('User Created', 'New user account added.');
                await this.loadAdminUsers();
            } catch (e) {
                this.triggerToast('Create User Failed', 'Network error while creating user.');
            } finally {
                this.accountBusy = false;
            }
        },

        async adminUpdateUser() {
            if (!this.hasAdminAccess() || !this.adminEditForm.targetUsername) return;
            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_update_user', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        target_username: this.adminEditForm.targetUsername,
                        username: this.adminEditForm.username,
                        email: this.adminEditForm.email,
                        role: this.adminEditForm.role,
                        email_verified: this.adminEditForm.emailVerified
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Update User Failed', res.error);
                    return;
                }

                this.triggerToast('User Updated', 'User account details were updated.');
                this.adminEditForm = {
                    targetUsername: '', username: '', email: '', role: 'user', emailVerified: true, resetTrustedDevices: false
                };
                await this.loadAdminUsers();
                await this.loadProfile();
            } catch (e) {
                this.triggerToast('Update User Failed', 'Network error while updating user.');
            } finally {
                this.accountBusy = false;
            }
        },

        async adminResetUserPassword() {
            if (!this.hasAdminAccess()) return;
            if (!this.adminResetPasswordForm.targetUsername || !this.adminResetPasswordForm.newPassword) {
                this.triggerToast('Missing Fields', 'Target username and new password are required.');
                return;
            }

            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_reset_user_password', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        target_username: this.adminResetPasswordForm.targetUsername,
                        new_password: this.adminResetPasswordForm.newPassword
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Reset Password Failed', res.error);
                    return;
                }

                this.adminResetPasswordForm = { targetUsername: '', newPassword: '' };
                this.triggerToast('Password Reset', 'User password reset and devices revoked.');
                await this.loadAdminUsers();
            } catch (e) {
                this.triggerToast('Reset Password Failed', 'Network error while resetting password.');
            } finally {
                this.accountBusy = false;
            }
        },

        async adminRevokeUserDevices(username) {
            if (!this.hasAdminAccess() || !username) return;
            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_revoke_user_devices', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ target_username: username })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Revoke Failed', res.error);
                    return;
                }

                this.triggerToast('Devices Revoked', `Trusted devices revoked for ${username}.`);
                await this.loadAdminUsers();
            } catch (e) {
                this.triggerToast('Revoke Failed', 'Network error while revoking devices.');
            } finally {
                this.accountBusy = false;
            }
        },

        async adminSetUserSuspension(username, suspend = true) {
            if (!this.hasAdminAccess() || !username) return;

            const verb = suspend ? 'Suspend' : 'Unsuspend';
            const prompt = suspend
                ? `Suspend user ${username}? This immediately revokes trusted devices and blocks login.`
                : `Unsuspend user ${username}? They will be allowed to log in again.`;
            if (!confirm(prompt)) {
                return;
            }

            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_set_user_suspension', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ target_username: username, suspend })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast(`${verb} Failed`, res.error);
                    return;
                }

                this.triggerToast(suspend ? 'User Suspended' : 'User Unsuspended', res.message || `${username} updated.`);
                await this.loadAdminUsers();
            } catch (e) {
                this.triggerToast(`${verb} Failed`, 'Network error while updating suspension status.');
            } finally {
                this.accountBusy = false;
            }
        },

        async adminDeleteUser(username) {
            if (!this.hasAdminAccess() || !username) return;
            if (!confirm(`Delete user ${username}? This removes their account and remote data snapshots.`)) {
                return;
            }

            this.accountBusy = true;
            try {
                const r = await fetch('api.php?action=admin_delete_user', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ target_username: username })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Delete User Failed', res.error);
                    return;
                }

                this.triggerToast('User Deleted', `${username} was deleted.`);
                await this.loadAdminUsers();
            } catch (e) {
                this.triggerToast('Delete User Failed', 'Network error while deleting user.');
            } finally {
                this.accountBusy = false;
            }
        },

        syncStorageDraftFromStatus() {
            this.storageConfigDraft = {
                driver: this.storageConfigStatus?.driver || 'sqlite',
                mysql: {
                    host: this.storageConfigStatus?.mysql?.host || '127.0.0.1',
                    port: Number(this.storageConfigStatus?.mysql?.port || 3306),
                    database: this.storageConfigStatus?.mysql?.database || '',
                    username: this.storageConfigStatus?.mysql?.username || '',
                    password: '',
                    charset: this.storageConfigStatus?.mysql?.charset || 'utf8mb4'
                }
            };
        },

        async loadStorageStatus() {
            if (!this.isSuperAdmin()) return;
            this.storageConfigBusy = true;
            try {
                const r = await fetch('api.php?action=superadmin_storage_status', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Storage Status Failed', res.error);
                    return;
                }
                this.storageConfigStatus = res.storage || this.storageConfigStatus;
                this.syncStorageDraftFromStatus();

                if (this.storageConfigStatus?.driver === 'sqlite' && this.storageConfigStatus?.sqlite_file_exists === false) {
                    const createSqlite = confirm('SQLite database file is missing. Create a fresh SQLite database now?\nChoose Cancel to switch the storage driver to MySQL instead.');
                    if (createSqlite) {
                        await this.initializeSqliteStorage();
                    } else {
                        this.storageConfigDraft.driver = 'mysql';
                        this.triggerToast('SQLite File Missing', 'Switch to MySQL and enter your DB settings, then apply the configuration.');
                    }
                }
            } catch (e) {
                this.triggerToast('Storage Status Failed', 'Network error while loading storage config.');
            } finally {
                this.storageConfigBusy = false;
            }
        },

        async initializeSqliteStorage() {
            try {
                const r = await fetch('api.php?action=superadmin_storage_init', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('SQLite Init Failed', res.error);
                    return;
                }
                await this.loadStorageStatus();
                this.triggerToast('SQLite Ready', res.message || 'SQLite database file is ready for use.');
            } catch (e) {
                this.triggerToast('SQLite Init Failed', 'Network error while creating the SQLite database file.');
            }
        },

        async testStorageConfig() {
            if (!this.isSuperAdmin()) return;
            this.storageConfigBusy = true;
            try {
                const r = await fetch('api.php?action=superadmin_storage_test', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(this.storageConfigDraft)
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Storage Test Failed', res.error);
                    return;
                }
                this.triggerToast('Storage Test Passed', res.message || 'Storage connection test succeeded.');
            } catch (e) {
                this.triggerToast('Storage Test Failed', 'Network error while testing storage config.');
            } finally {
                this.storageConfigBusy = false;
            }
        },

        async loadAuditLogs() {
            if (!this.isSuperAdmin()) return;
            try {
                const params = new URLSearchParams({
                    search: this.auditLogFilters.search || '',
                    level: this.auditLogFilters.level === 'all' ? '' : this.auditLogFilters.level,
                    log_action: this.auditLogFilters.action || '',
                    username: this.auditLogFilters.username || '',
                    limit: String(this.auditLogFilters.limit || 100)
                });
                const r = await fetch(`api.php?action=superadmin_view_logs&${params.toString()}`, {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Audit Log Failed', res.error);
                    return;
                }
                this.auditLogs = res.logs || [];
            } catch (e) {
                this.triggerToast('Audit Log Failed', 'Network error while loading audit logs.');
            }
        },

        async saveStorageConfig() {
            if (!this.isSuperAdmin()) return;
            this.storageConfigBusy = true;
            try {
                const r = await fetch('api.php?action=superadmin_storage_configure', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(this.storageConfigDraft)
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Storage Apply Failed', res.error);
                    return;
                }

                this.storageConfigStatus = res.storage || this.storageConfigStatus;
                this.syncStorageDraftFromStatus();
                this.triggerToast('Storage Updated', res.message || 'Storage driver configuration was applied.');
            } catch (e) {
                this.triggerToast('Storage Apply Failed', 'Network error while applying storage config.');
            } finally {
                this.storageConfigBusy = false;
            }
        },

        getOnboardingStorageKey() {
            return `notes_os_onboarding_done_${this.auth.username || 'guest'}`;
        },

        hasCompletedOnboarding() {
            return localStorage.getItem(this.getOnboardingStorageKey()) === '1';
        },

        markOnboardingCompleted() {
            localStorage.setItem(this.getOnboardingStorageKey(), '1');
        },

        openOnboarding(mode = 'first-time') {
            this.onboardingMode = mode;
            this.onboardingStep = mode === 'manual' ? this.onboardingSlides.length - 1 : 0;
            this.showOnboardingModal = true;
        },

        closeOnboarding() {
            this.showOnboardingModal = false;
            this.onboardingStep = 0;
            if (this.onboardingMode === 'first-time') {
                this.markOnboardingCompleted();
            }
        },

        nextOnboardingStep() {
            if (this.onboardingStep < this.onboardingSlides.length - 1) {
                this.onboardingStep += 1;
            }
        },

        prevOnboardingStep() {
            if (this.onboardingStep > 0) {
                this.onboardingStep -= 1;
            }
        },

        startBlankWorkspace() {
            this.workspaces = [];
            this.tasks = [];
            this.notes = [];
            this.activeWorkspaceId = null;
            this.saveData();
            this.markOnboardingCompleted();
            this.showOnboardingModal = false;
            this.onboardingStep = 0;
            this.triggerToast('Blank Workspace Ready', 'Started with a clean workspace state.');
        },

        generateSampleData() {
            this.seedDatabase();
            this.markOnboardingCompleted();
            this.showOnboardingModal = false;
            this.onboardingStep = 0;
            this.triggerToast('Sample Data Injected', 'Demo workspace and records were generated.');
        },

        handleGlobalContextMenu(event) {
            if (!this.auth.ready || !this.auth.isAuthenticated) {
                return;
            }

            this.openContextMenu(event, 'global', null);
        },

        hydrateLocalWorkspaceState() {
            if (this.workspaceStateHydrated) return;

            const savedWidth = localStorage.getItem('notes_os_pane_width');
            if (savedWidth) {
                this.notesWidth = parseInt(savedWidth, 10);
            }

            const db = localStorage.getItem('notes_os_db');
            if (db) {
                try {
                    const parsed = JSON.parse(db);
                    this.workspaces = parsed.workspaces || [];
                    this.tasks = parsed.tasks || [];
                    this.notes = parsed.notes || [];
                    this.notes.forEach(n => {
                        if (n.groupId === undefined || n.groupId === null) {
                            n.groupId = '';
                        }
                    });
                    this.activeWorkspaceId = parsed.activeWorkspaceId || null;
                } catch (e) {
                    console.error('Error loading database, resetting...', e);
                    this.workspaces = [];
                    this.tasks = [];
                    this.notes = [];
                    this.activeWorkspaceId = null;
                    return;
                }
            }

            if (!this.activeWorkspaceId && this.workspaces.length > 0) {
                this.activeWorkspaceId = this.workspaces[0].id;
            }

            this.workspaceStateHydrated = true;
        },

        initializeWorkspaceRuntime() {
            if (this.workspaceRuntimeInitialized) return;

            this.$watch('activeWorkspaceId', (id) => {
                this.saveData();
                this.selectFirstNoteOfWorkspace();
            });

            this.$watch('editingTaskId', (id) => {
                this.taskEditorSyncedSignature = '';
                this.mountTaskEditor(id);
            });

            this.$watch('editingTaskRemoteSignature', (signature, previous) => {
                if (!signature || signature === previous) return;
                this.$nextTick(() => {
                    this.syncActiveTaskEditorFromState(true);
                    if (!this.taskQuillInstance) {
                        this.$nextTick(() => this.syncActiveTaskEditorFromState(true));
                    }
                });
            });

            this.$watch('activeNoteId', (id) => {
                this.noteEditorSyncedSignature = '';
                this.mountNoteEditor(id);
            });

            this.$watch('activeNoteRemoteSignature', (signature, previous) => {
                if (!signature || signature === previous) return;
                this.$nextTick(() => {
                    this.syncActiveNoteEditorFromState(true);
                    if (!this.noteQuillInstance) {
                        this.$nextTick(() => this.syncActiveNoteEditorFromState(true));
                    }
                });
            });

            this.$nextTick(() => {
                this.selectFirstNoteOfWorkspace();
                if (this.activeNoteId) {
                    this.mountNoteEditor(this.activeNoteId);
                }
            });

            this.startSyncHeartbeat();
            this.startRealtimeSync();
            this.measurePerformanceSnapshot();
            this.workspaceRuntimeInitialized = true;
        },

        measurePerformanceSnapshot() {
            try {
                const nav = performance.getEntriesByType('navigation')[0] || null;
                const resources = performance.getEntriesByType('resource') || [];
                const usedHeap = typeof performance.memory?.usedJSHeapSize === 'number'
                    ? Math.round(performance.memory.usedJSHeapSize / 1048576)
                    : 0;

                this.performanceMetrics = {
                    loadMs: nav ? Math.max(0, Math.round(nav.loadEventEnd - nav.startTime)) : 0,
                    memoryMB: usedHeap,
                    domNodes: document.querySelectorAll('*').length,
                    resourceCount: resources.length,
                    lastUpdated: new Date().toLocaleTimeString()
                };
            } catch (e) {
                this.performanceMetrics = {
                    loadMs: 0,
                    memoryMB: 0,
                    domNodes: 0,
                    resourceCount: 0,
                    lastUpdated: new Date().toLocaleTimeString()
                };
            }
        },

        startSyncHeartbeat() {
            if (this.syncHeartbeatId) return;

            this.syncHeartbeatId = setInterval(() => {
                if (this.realtimeConnected) {
                    return;
                }
                this.checkSyncMeta();
            }, 5000);
        },

        stopSyncHeartbeat() {
            if (this.syncHeartbeatId) {
                clearInterval(this.syncHeartbeatId);
                this.syncHeartbeatId = null;
            }
        },

        clearRealtimeTimers() {
            if (this.realtimeReconnectTimer) {
                clearTimeout(this.realtimeReconnectTimer);
                this.realtimeReconnectTimer = null;
            }
            if (this.realtimeTokenRefreshTimer) {
                clearTimeout(this.realtimeTokenRefreshTimer);
                this.realtimeTokenRefreshTimer = null;
            }
        },

        scheduleRealtimeReconnect(delayMs = null) {
            if (!this.auth.isAuthenticated || this.realtimeReconnectTimer || this.realtimePollingOnly) {
                return;
            }

            this.realtimeFailCount += 1;
            if (this.realtimeFailCount >= this.realtimeMaxReconnectAttempts) {
                this.realtimePollingOnly = true;
                console.warn('[Realtime] WebSocket unavailable — using polling fallback.');
                return;
            }

            const delay = delayMs ?? Math.min(30000, 2500 * Math.pow(2, this.realtimeFailCount - 1));
            this.realtimeReconnectTimer = setTimeout(() => {
                this.realtimeReconnectTimer = null;
                this.startRealtimeSync();
            }, delay);
        },

        scheduleRealtimeTokenRefresh(ttlSeconds = 3600) {
            if (this.realtimeTokenRefreshTimer) {
                clearTimeout(this.realtimeTokenRefreshTimer);
            }

            const refreshMs = Math.max(60000, (Number(ttlSeconds) - 120) * 1000);
            this.realtimeTokenRefreshTimer = setTimeout(() => {
                this.realtimeTokenRefreshTimer = null;
                if (!this.auth.isAuthenticated) {
                    return;
                }
                this.fetchRealtimeConfig(true);
            }, refreshMs);
        },

        async fetchRealtimeConfig(reconnect = false) {
            if (!this.auth.isAuthenticated) {
                return false;
            }

            try {
                const r = await fetch('api.php?action=get_realtime_config', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (!res.success) {
                    return false;
                }

                this.realtimeWsUrl = res.ws_url || '';
                this.realtimeToken = res.token || '';
                this.scheduleRealtimeTokenRefresh(res.token_ttl || 3600);

                if (reconnect) {
                    this.stopRealtimeSync(false);
                    this.connectRealtimeSocket();
                }

                return !!(this.realtimeWsUrl && this.realtimeToken);
            } catch (err) {
                console.debug('[Realtime] Config fetch failed:', err);
                return false;
            }
        },

        async startRealtimeSync() {
            if (!this.auth.isAuthenticated || this.realtimeConnecting) {
                return;
            }

            const ready = await this.fetchRealtimeConfig();
            if (!ready) {
                this.scheduleRealtimeReconnect(4000);
                return;
            }

            this.connectRealtimeSocket();
        },

        connectRealtimeSocket() {
            if (!this.auth.isAuthenticated || !this.realtimeWsUrl || !this.realtimeToken || this.realtimePollingOnly) {
                return;
            }

            if (this.realtimeSocket && (this.realtimeSocket.readyState === WebSocket.OPEN || this.realtimeSocket.readyState === WebSocket.CONNECTING)) {
                return;
            }

            this.realtimeConnecting = true;

            try {
                this.realtimeSocket = new WebSocket(this.realtimeWsUrl);
            } catch (err) {
                this.realtimeConnecting = false;
                console.debug('[Realtime] Socket init failed:', err);
                this.scheduleRealtimeReconnect();
                return;
            }

            this.realtimeSocket.onopen = () => {
                this.realtimeConnecting = false;
                this.realtimeSocket.send(JSON.stringify({
                    type: 'auth',
                    token: this.realtimeToken,
                    tab_id: this.realtimeTabId
                }));
            };

            this.realtimeSocket.onmessage = (event) => {
                this.handleRealtimeMessage(event.data);
            };

            this.realtimeSocket.onerror = () => {
                this.realtimeConnecting = false;
            };

            this.realtimeSocket.onclose = () => {
                const wasConnected = this.realtimeConnected;
                this.realtimeConnected = false;
                this.realtimeConnecting = false;
                this.realtimeSocket = null;

                if (wasConnected) {
                    console.debug('[Realtime] Socket closed, falling back to heartbeat polling.');
                }

                if (this.auth.isAuthenticated) {
                    this.scheduleRealtimeReconnect();
                }
            };
        },

        handleRealtimeMessage(raw) {
            let message = null;
            try {
                message = JSON.parse(raw);
            } catch (err) {
                return;
            }

            if (!message || typeof message !== 'object') {
                return;
            }

            const type = String(message.type || '');

            if (type === 'auth_ok') {
                this.realtimeConnected = true;
                this.realtimeFailCount = 0;
                this.realtimePollingOnly = false;
                this.realtimeSocket?.send(JSON.stringify({
                    type: 'presence',
                    status: 'online',
                    tab_id: this.realtimeTabId
                }));
                return;
            }

            if (type === 'auth_error') {
                this.realtimeConnected = false;
                this.realtimeSocket?.close();
                this.fetchRealtimeConfig(true);
                return;
            }

            if (type !== 'event') {
                return;
            }

            if (message.event === 'state_changed') {
                const sourceTabId = message.payload?.tab_id || null;
                if (sourceTabId && sourceTabId === this.realtimeTabId) {
                    return;
                }

                this.getCloudState();
            }
        },

        stopRealtimeSync(clearHeartbeat = true) {
            this.clearRealtimeTimers();
            if (this.cloudSaveTimer) {
                clearTimeout(this.cloudSaveTimer);
                this.cloudSaveTimer = null;
            }
            this.realtimeConnected = false;
            this.realtimeConnecting = false;

            if (this.realtimeSocket) {
                try {
                    this.realtimeSocket.onopen = null;
                    this.realtimeSocket.onmessage = null;
                    this.realtimeSocket.onerror = null;
                    this.realtimeSocket.onclose = null;
                    this.realtimeSocket.close();
                } catch (err) {
                    // ignore close errors during teardown
                }
                this.realtimeSocket = null;
            }

            if (clearHeartbeat) {
                this.stopSyncHeartbeat();
            }
        },

        checkSyncMeta() {
            if (!this.auth.isAuthenticated || this.isLoadingData) {
                return;
            }

            if (this.cloudStateRequestInFlight) {
                return;
            }

            if (this.syncMetaRequestInFlight) {
                return;
            }

            this.syncMetaRequestInFlight = true;

            fetch('api.php?action=get_state_meta', {
                credentials: 'same-origin',
                cache: 'no-store'
            })
                .then(r => r.json())
                .then(res => {
                    if (!res.success) {
                        return;
                    }

                    const incomingVersion = Number.isFinite(Number(res.version)) ? Number(res.version) : 0;
                    if (incomingVersion > this.lastServerVersion) {
                        this.getCloudState();
                    }
                })
                .catch(err => console.debug('[Sync-Heartbeat] State meta poll failed:', err))
                .finally(() => {
                    this.syncMetaRequestInFlight = false;
                });
        },

        handleServerStateResponse(res) {
            if (!res || !res.success) return;

            const incomingVersion = Number.isFinite(Number(res.version)) ? Number(res.version) : 0;
            if (incomingVersion > this.lastServerVersion) {
                this.lastServerVersion = incomingVersion;
            }

            if (!res.data) return;

            const currentLocal = JSON.stringify({
                workspaces: this.workspaces,
                tasks: this.tasks,
                notes: this.notes,
                activeWorkspaceId: this.activeWorkspaceId
            });
            const incomingCloud = JSON.stringify(res.data);

            if (currentLocal !== incomingCloud) {
                this.applyIncomingCloudState(res.data);
            }
        },

        applyThemeClass() {
            const htmlEl = document.documentElement;
            htmlEl.classList.remove('dark', 'vercel-light', 'vercel-dark', 'system24');

            if (this.currentTheme === 'vercel-light') {
                htmlEl.classList.remove('dark');
                htmlEl.classList.add('vercel-light');
            } else if (this.currentTheme === 'vercel-dark') {
                htmlEl.classList.add('dark', 'vercel-dark');
            } else if (this.currentTheme === 'system24') {
                htmlEl.classList.add('dark', 'system24');
            }

            // Dynamic System24 Custom Color Injection
            let styleEl = document.getElementById('dynamic-sys24-styles');
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'dynamic-sys24-styles';
                document.head.appendChild(styleEl);
            }

            if (this.currentTheme === 'system24') {
                const c1 = this.system24Config.color1;
                const c2 = this.system24Config.color2;
                const isGrad = this.system24Config.isGradient;

                let borderHov = isGrad ? c2 : c1;
                let textGradStyle = '';

                if (isGrad) {
                    textGradStyle = `.system24 .glow-text {
                        background: linear-gradient(135deg, ${c1}, ${c2});
                        -webkit-background-clip: text;
                        -webkit-text-fill-color: transparent !important;
                    }`;
                } else {
                    textGradStyle = `.system24 .glow-text {
                        color: ${c1} !important;
                        text-shadow: 0 0 5px ${c1}cc;
                        -webkit-text-fill-color: initial !important;
                    }`;
                }

                styleEl.innerHTML = `
                    .system24 {
                        --border-color: ${c1}70 !important;
                        --border-hover: ${borderHov} !important;
                        --text-primary: ${c1} !important;
                        --text-secondary: ${c1}b5 !important;
                        --text-muted: ${c1}50 !important;
                        --accent-color: ${c1} !important;
                        --glow-intensity: 0 0 12px ${c1}40 !important;
                        --bg-primary: #020502 !important;
                        --bg-secondary: #050d05 !important;
                        --bg-tertiary: #081408 !important;
                    }
                    ${textGradStyle}
                    .system24 .sys24-border-active {
                        border-color: ${c1} !important;
                    }
                    .system24 .crt-scanline-overlay {
                        background: linear-gradient(${c1}03 1px, transparent 1px) !important;
                    }
                    .system24 .ql-editor, .system24 select, .system24 input, .system24 textarea {
                        color: ${c1} !important;
                    }
                    .system24 .ql-stroke {
                        stroke: ${c1} !important;
                    }
                    .system24 .ql-fill {
                        fill: ${c1} !important;
                    }
                `;
            } else {
                styleEl.innerHTML = '';
            }
        },

        seedDatabase() {
            this.workspaces = [
                {
                    id: 'ws-agency',
                    name: 'Acme Agency',
                    icon: '⚡',
                    color: '#0070f3',
                    groups: [
                        { id: 'g-backlog', name: 'Backlog', color: '#71717a' },
                        { id: 'g-sprintDynamic', name: 'Sprint Board', color: '#3b82f6' },
                        { id: 'g-shipped', name: 'Completed', color: '#10b981' }
                    ]
                },
                {
                    id: 'ws-personal',
                    name: 'Personal Sandbox',
                    icon: '🏠',
                    color: '#fbbf24',
                    groups: [
                        { id: 'g-todo', name: 'Daily Chores', color: '#fb7185' },
                        { id: 'g-someday', name: 'Someday/Maybe', color: '#a78bfa' }
                    ]
                }
            ];

            this.tasks = [
                {
                    id: 1001,
                    workspaceId: 'ws-agency',
                    groupId: 'g-sprintDynamic',
                    title: 'Design Vercel-style clean landing page structure',
                    done: false,
                    priority: 'urgent',
                    dueDate: new Date().toISOString().split('T')[0],
                    description: '<p>The layout must have strict light/dark configurations, micro-boundaries, high-contrast, elegant typography, and monospace sub-themes.</p>'
                },
                {
                    id: 1002,
                    workspaceId: 'ws-agency',
                    groupId: 'g-sprintDynamic',
                    title: 'Add workspaces and nested grouped task workflows',
                    done: true,
                    priority: 'high',
                    dueDate: '',
                    description: '<p>Users should be able to create unlimited work themes, customize emoji icons, and add nested task columns or lists.</p>'
                },
                {
                    id: 1003,
                    workspaceId: 'ws-agency',
                    groupId: 'g-backlog',
                    title: 'Optimize CSS bundling & refactor code splitting',
                    done: false,
                    priority: 'medium',
                    dueDate: '',
                    description: '<p>Currently separating single files for cleaner maintenance and faster render execution.</p>'
                },
                {
                    id: 1004,
                    workspaceId: 'ws-personal',
                    groupId: 'g-todo',
                    title: 'Buy fresh espresso beans',
                    done: false,
                    priority: 'medium',
                    dueDate: new Date().toISOString().split('T')[0],
                    description: '<p>Dark roast preferred for latte art practices.</p>'
                }
            ];

            this.notes = [
                {
                    id: 2001,
                    workspaceId: 'ws-agency',
                    title: 'Design System Principles',
                    content: 'Keep borders sharp. Neutral tones are absolute. Hover triggers minimal opacity shifts rather than loud gradient explosions. Grid-based structure is paramount.',
                    isPinned: true,
                    lastEdited: new Date().toISOString()
                },
                {
                    id: 2002,
                    workspaceId: 'ws-agency',
                    title: 'Sprint Retrospective',
                    content: 'Ensure all tasks have rich-text annotations. Separation of HTML, CSS, and JS enhances loading performance and Developer Experience (DX).',
                    isPinned: false,
                    lastEdited: new Date().toISOString()
                },
                {
                    id: 2003,
                    workspaceId: 'ws-personal',
                    title: 'Weekend Reading List',
                    content: '- High Performance Web Architectures\n- Designing Data-Intensive Systems\n- Poetry of the Monospace Console',
                    isPinned: false,
                    lastEdited: new Date().toISOString()
                }
            ];

            this.activeWorkspaceId = 'ws-agency';
            this.saveData();
        },

        saveData() {
            if (this.isLoadingData) return;

            const payload = {
                workspaces: this.workspaces,
                tasks: this.tasks,
                notes: this.notes,
                activeWorkspaceId: this.activeWorkspaceId
            };
            localStorage.setItem('notes_os_db', JSON.stringify(payload));

            if (this.auth.isAuthenticated) {
                this.pendingCloudPayload = payload;
                this.scheduleCloudSave();
            }
        },

        scheduleCloudSave() {
            if (this.cloudSaveTimer) {
                clearTimeout(this.cloudSaveTimer);
            }

            this.cloudSaveTimer = setTimeout(() => {
                this.cloudSaveTimer = null;
                this.flushCloudSave();
            }, this.cloudSaveDebounceMs);
        },

        flushCloudSave() {
            if (!this.auth.isAuthenticated || !this.pendingCloudPayload || this.cloudSaveInFlight) {
                return;
            }

            const payload = this.pendingCloudPayload;
            this.pendingCloudPayload = null;
            this.cloudSaveInFlight = true;

            fetch('api.php?action=save_state', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    data: payload,
                    tab_id: this.realtimeTabId
                })
            })
                .then(r => r.json())
                .then(res => {
                    if (res.error) {
                        console.error('[Sync] Save error:', res.error);
                        this.pendingCloudPayload = payload;
                        this.scheduleCloudSave();
                        return;
                    }
                    if (Number.isFinite(Number(res.version))) {
                        this.lastServerVersion = Number(res.version);
                    }
                })
                .catch(err => {
                    console.error('[Sync] Server unreachable:', err);
                    this.pendingCloudPayload = payload;
                    this.scheduleCloudSave();
                })
                .finally(() => {
                    this.cloudSaveInFlight = false;
                    if (this.pendingCloudPayload) {
                        this.scheduleCloudSave();
                    }
                });
        },

        // --- AUTH & SYNC ENGINE HANDLERS ---
        async checkAuthSession() {
            try {
                const r = await fetch('api.php?action=check_auth', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (res.authenticated) {
                    this.auth.isAuthenticated = true;
                    this.auth.username = res.username;
                    this.auth.email = res.email;
                    this.auth.role = res.role || 'user';
                    this.auth.canBootstrapSuperadmin = !!res.can_bootstrap_superadmin;

                    const cachedToken = this.getTrustedDeviceToken(res.username);
                    if (cachedToken) {
                        this.storeTrustedDeviceToken(res.username, res.email, cachedToken);
                    }

                    const hasLocalState = !!localStorage.getItem('notes_os_db');
                    this.hydrateLocalWorkspaceState();
                    this.triggerToast('Activated Session', `Restoring workspace data for ${res.username}.`);

                    const hasCloudState = await this.getCloudState();
                    if (!hasCloudState && !hasLocalState && !this.hasCompletedOnboarding()) {
                        this.openOnboarding('first-time');
                    }

                    this.initializeWorkspaceRuntime();
                    this.startRealtimeSync();
                } else {
                    this.stopRealtimeSync();
                    this.lastServerVersion = 0;
                    this.auth.isAuthenticated = false;
                    this.auth.canBootstrapSuperadmin = false;
                    this.closeTransientUi();
                    if (res.error) {
                        this.triggerToast('Session Ended', res.error);
                    }
                }
            } catch (err) {
                this.stopRealtimeSync();
                this.lastServerVersion = 0;
                this.auth.isAuthenticated = false;
                this.auth.canBootstrapSuperadmin = false;
                this.closeTransientUi();
                console.error('[Auth] Session bootstrap failed:', err);
            } finally {
                this.auth.ready = true;
                this.isLoadingData = false;
            }
        },

        async getCloudState() {
            if (this.cloudStateRequestInFlight) {
                return false;
            }

            let hasCloudState = false;
            try {
                this.cloudStateRequestInFlight = true;
                this.isLoadingData = true;
                const r = await fetch('api.php?action=get_state', {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                const res = await r.json();
                if (Number.isFinite(Number(res.version))) {
                    this.lastServerVersion = Number(res.version);
                }
                if (res.success && res.data) {
                    hasCloudState = true;
                    this.applyIncomingCloudState(res.data);
                    console.log('[Sync] Server state pulled correctly, synchronized layout.');
                } else if (res.success && !res.data) {
                    console.log('[Sync] No existing server state found for user yet.');
                }
            } catch (err) {
                console.error('[Sync] Pull error:', err);
            } finally {
                this.cloudStateRequestInFlight = false;
                this.isLoadingData = false;
                this.$nextTick(() => this.syncAllRichTextEditors(true));
            }

            return hasCloudState;
        },

        async submitRegister() {
            if (!this.auth.inputs.username || !this.auth.inputs.email || !this.auth.inputs.password) {
                this.auth.errorMessage = 'Please fill out all fields.';
                return;
            }
            this.auth.isLoading = true;
            this.auth.errorMessage = '';
            try {
                const r = await fetch('api.php?action=register', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.auth.inputs.username,
                        email: this.auth.inputs.email,
                        password: this.auth.inputs.password
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.auth.errorMessage = res.error;
                } else if (res.verify_required) {
                    this.auth.activeTab = 'verify';
                    this.auth.verifyUsername = res.username;
                    this.auth.verifyReason = 'register';
                    this.triggerToast('Verification Code Sent', res.message);
                }
            } catch (err) {
                this.auth.errorMessage = 'Network connection failure, failed to register.';
            } finally {
                this.auth.isLoading = false;
            }
        },

        async submitLogin() {
            if (!this.auth.inputs.identity || !this.auth.inputs.password) {
                this.auth.errorMessage = 'Credentials fields missing.';
                return;
            }
            this.auth.isLoading = true;
            this.auth.errorMessage = '';
            try {
                const r = await fetch('api.php?action=login', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        identity: this.auth.inputs.identity,
                        password: this.auth.inputs.password,
                        device_token: this.getTrustedDeviceToken(this.auth.inputs.identity)
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.auth.errorMessage = res.error;
                } else if (res.success && !res.verify_required) {
                    await this.completeAuthenticatedSession(res, 'Device Trusted');
                } else if (res.verify_required) {
                    this.auth.activeTab = 'verify';
                    this.auth.verifyUsername = res.username;
                    this.auth.verifyReason = 'login';
                    this.triggerToast('Verification Code Sent', res.message);
                }
            } catch (err) {
                this.auth.errorMessage = 'Network connection failed, could not verify logins.';
            } finally {
                this.auth.isLoading = false;
            }
        },

        async submitVerify() {
            if (!this.auth.inputs.code) {
                this.auth.errorMessage = 'Please input code.';
                return;
            }
            this.auth.isLoading = true;
            this.auth.errorMessage = '';
            try {
                const r = await fetch('api.php?action=verify_code', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: this.auth.verifyUsername,
                        code: this.auth.inputs.code
                    })
                });
                const res = await r.json();
                if (res.error) {
                    this.auth.errorMessage = res.error;
                } else if (res.success) {
                    await this.completeAuthenticatedSession(res, 'Access Authorized');
                }
            } catch (err) {
                this.auth.errorMessage = 'Verification check server error.';
            } finally {
                this.auth.isLoading = false;
            }
        },

        async logoutUser() {
            try {
                await fetch('api.php?action=logout', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' }
                });
                this.stopRealtimeSync();
                this.lastServerVersion = 0;
                this.auth.isAuthenticated = false;
                this.auth.username = null;
                this.auth.email = null;
                this.auth.role = 'user';
                this.auth.canBootstrapSuperadmin = false;
                this.auth.activeTab = 'login';
                this.auth.inputs.password = '';
                this.auth.inputs.code = '';
                this.closeTransientUi();
                this.triggerToast('Session Destroyed', 'Logged out. Loaded local scratchpad database.');
                localStorage.removeItem('notes_os_db');
                this.workspaceStateHydrated = false;
                this.seedDatabase();
            } catch (e) {
                console.error('[Auth] Logout failed:', e);
            }
        },

        async forgetThisDevice() {
            try {
                const username = this.auth.username;
                const email = this.auth.email;
                const deviceToken = this.getTrustedDeviceToken(username) || this.getTrustedDeviceToken(email);

                if (!deviceToken) {
                    this.triggerToast('No Trusted Device', 'No trusted-device token found for this browser.');
                    return;
                }

                const r = await fetch('api.php?action=forget_device', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_token: deviceToken })
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Forget Device Failed', res.error);
                    return;
                }

                this.clearTrustedDeviceToken(username, email);
                this.triggerToast('Device Forgotten', 'This browser will require email verification on next login.');
            } catch (e) {
                this.triggerToast('Forget Device Failed', 'Network error while revoking current device trust.');
            }
        },

        async logoutAllTrustedDevices() {
            try {
                const r = await fetch('api.php?action=logout_all_devices', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' }
                });
                const res = await r.json();
                if (res.error) {
                    this.triggerToast('Trust Reset Failed', res.error);
                    return;
                }

                this.clearTrustedDeviceToken(this.auth.username, this.auth.email);
                this.triggerToast('Trusted Devices Revoked', 'All remembered devices were removed for this account.');
            } catch (e) {
                this.triggerToast('Trust Reset Failed', 'Network error while revoking trusted devices.');
            }
        },

        // --- SYSTEM24 CONFIG LOGIC ---
        applyPresetSys24(presetName) {
            this.system24Config.preset = presetName;
            if (presetName === 'matrix') {
                this.system24Config.color1 = '#39ff14';
                this.system24Config.color2 = '#00ff44';
                this.system24Config.isGradient = false;
            } else if (presetName === 'amber') {
                this.system24Config.color1 = '#ffb000';
                this.system24Config.color2 = '#ff8000';
                this.system24Config.isGradient = false;
            } else if (presetName === 'vaporwave') {
                this.system24Config.color1 = '#ff007f';
                this.system24Config.color2 = '#00f0ff';
                this.system24Config.isGradient = true;
            } else if (presetName === 'cyberpunk') {
                this.system24Config.color1 = '#ff0055';
                this.system24Config.color2 = '#ffff00';
                this.system24Config.isGradient = true;
            } else if (presetName === 'laser-blue') {
                this.system24Config.color1 = '#00f0ff';
                this.system24Config.color2 = '#7000ff';
                this.system24Config.isGradient = true;
            }
        },

        // --- CONTEXT MENU ENGINE ---
        openContextMenu(event, type, targetId, targetExtra = null) {
            if (!this.auth.ready || !this.auth.isAuthenticated) {
                return;
            }

            const requiresWorkspace = type === 'group' || type === 'task' || type === 'note';
            if (requiresWorkspace && !this.ensureWorkspace('Context menu actions')) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            this.contextMenu.show = true;
            this.contextMenu.type = type;
            this.contextMenu.targetId = targetId;
            this.contextMenu.targetExtra = targetExtra;

            // Offset to prevent edge overflows
            let x = event.clientX;
            let y = event.clientY;
            const menuWidth = 190;
            const menuHeight = 220;

            if (x + menuWidth > window.innerWidth) {
                x = window.innerWidth - menuWidth - 8;
            }
            if (y + menuHeight > window.innerHeight) {
                y = window.innerHeight - menuHeight - 8;
            }
            this.contextMenu.x = x;
            this.contextMenu.y = y;
        },

        // --- WORKSPACE OPERATIONS ---
        openNewWorkspaceModal() {
            this.editingWorkspaceId = null;
            this.newWorkspaceName = '';
            this.newWorkspaceIcon = '📁';
            this.newWorkspaceColor = '#0070f3';
            this.showWorkspaceModal = true;
        },

        openEditWorkspaceModal(ws) {
            this.editingWorkspaceId = ws.id;
            this.newWorkspaceName = ws.name;
            this.newWorkspaceIcon = ws.icon || '📁';
            this.newWorkspaceColor = ws.color || '#0070f3';
            this.showWorkspaceModal = true;
        },

        saveWorkspace() {
            if (!this.newWorkspaceName.trim()) return;

            if (this.editingWorkspaceId) {
                const ws = this.workspaces.find(w => w.id === this.editingWorkspaceId);
                if (ws) {
                    ws.name = this.newWorkspaceName.trim();
                    ws.icon = this.newWorkspaceIcon;
                    ws.color = this.newWorkspaceColor;
                    this.triggerToast('Workspace Saved', `Updated workspace credentials.`);
                }
            } else {
                const id = 'ws-' + Date.now();
                this.workspaces.push({
                    id,
                    name: this.newWorkspaceName.trim(),
                    icon: this.newWorkspaceIcon,
                    color: this.newWorkspaceColor,
                    groups: [
                        { id: 'g-' + Date.now() + '-1', name: 'To Do', color: '#71717a' },
                        { id: 'g-' + Date.now() + '-2', name: 'In Progress', color: '#0070f3' },
                        { id: 'g-' + Date.now() + '-3', name: 'Completed', color: '#10b981' }
                    ]
                });
                this.activeWorkspaceId = id;
                this.triggerToast('Workspace Initialized', `Created and activated '${this.newWorkspaceName}'`);
            }

            this.showWorkspaceModal = false;
            this.saveData();
        },

        deleteWorkspace(id) {
            if (this.workspaces.length <= 1) {
                this.triggerToast('Operation Blocked', 'You must maintain at least one active workspace.');
                return;
            }

            if (confirm('Are you absolute? Deleting this workspace will also erase nested groups, tasks, and notes.')) {
                this.workspaces = this.workspaces.filter(w => w.id !== id);
                this.tasks = this.tasks.filter(t => t.workspaceId !== id);
                this.notes = this.notes.filter(n => n.workspaceId !== id);

                if (this.activeWorkspaceId === id) {
                    this.activeWorkspaceId = this.workspaces[0].id;
                }

                this.saveData();
                this.triggerToast('Workspace Purged', 'All related workflow records have been destroyed.');
            }
        },

        duplicateWorkspace(wsId) {
            const original = this.workspaces.find(w => w.id === wsId);
            if (!original) return;

            const newWsId = 'ws-' + Date.now();
            const newWorkspace = {
                id: newWsId,
                name: original.name + ' (Copy)',
                icon: original.icon,
                color: original.color,
                groups: []
            };

            const groupMap = {};
            original.groups.forEach((g, idx) => {
                const newGrpId = 'g-' + Date.now() + '-' + idx;
                groupMap[g.id] = newGrpId;
                newWorkspace.groups.push({
                    id: newGrpId,
                    name: g.name,
                    color: g.color
                });
            });

            this.workspaces.push(newWorkspace);

            // Copy matching tasks
            this.tasks.filter(t => t.workspaceId === wsId).forEach((t, idx) => {
                this.tasks.push({
                    id: 't-' + Date.now() + '-' + idx + '-' + Math.random().toString(36).substr(2, 4),
                    workspaceId: newWsId,
                    groupId: groupMap[t.groupId] || '',
                    title: t.title,
                    priority: t.priority,
                    dueDate: t.dueDate,
                    done: t.done,
                    description: t.description || ''
                });
            });

            // Copy matching notes
            this.notes.filter(n => n.workspaceId === wsId).forEach((n, idx) => {
                this.notes.push({
                    id: 'n-' + Date.now() + '-' + idx + '-' + Math.random().toString(36).substr(2, 4),
                    workspaceId: newWsId,
                    groupId: groupMap[n.groupId] || '',
                    title: n.title,
                    content: n.content,
                    isPinned: n.isPinned,
                    lastEdited: new Date().toISOString()
                });
            });

            this.activeWorkspaceId = newWsId;
            this.saveData();
            this.triggerToast('Workspace Cloned', `Created replica of '${original.name}'`);
        },

        completeAllWorkspaceTasks(wsId) {
            const count = this.tasks.filter(t => t.workspaceId === wsId && !t.done).length;
            this.tasks.forEach(t => {
                if (t.workspaceId === wsId) {
                    t.done = true;
                }
            });
            this.saveData();
            this.triggerToast('Campaign Completed', `Resolved all ${count} pending actions.`);
        },

        shiftGroupOrder(groupId, direction) {
            const ws = this.activeWorkspace;
            if (!ws) return;
            const index = ws.groups.findIndex(g => g.id === groupId);
            if (index === -1) return;

            const newIndex = direction === 'left' ? index - 1 : index + 1;
            if (newIndex < 0 || newIndex >= ws.groups.length) return;

            // Swap details
            const temp = ws.groups[index];
            ws.groups[index] = ws.groups[newIndex];
            ws.groups[newIndex] = temp;

            this.saveData();
            this.triggerToast('Pipeline Reindexed', `Shifted column state.`);
        },

        renameGroup(groupId) {
            const ws = this.activeWorkspace;
            if (!ws) return;
            const grp = ws.groups.find(g => g.id === groupId);
            if (!grp) return;
            const newName = prompt('Enter new column header name:', grp.name);
            if (newName && newName.trim().length > 0) {
                grp.name = newName.trim();
                this.saveData();
                this.triggerToast('Pipeline Renamed', `Locked new column header: ${newName}`);
            }
        },

        completeAllGroupTasks(groupId) {
            const count = this.tasks.filter(t => t.groupId === groupId && !t.done).length;
            this.tasks.forEach(t => {
                if (t.groupId === groupId) {
                    t.done = true;
                }
            });
            this.saveData();
            this.triggerToast('Column Synchronized', `Completed ${count} column actions.`);
        },

        cloneTask(taskId) {
            const orig = this.tasks.find(t => t.id === taskId);
            if (!orig) return;
            const duplicate = {
                id: 't-' + Date.now(),
                workspaceId: orig.workspaceId,
                groupId: orig.groupId,
                title: orig.title + ' (Copy)',
                priority: orig.priority,
                dueDate: orig.dueDate,
                done: orig.done,
                description: orig.description || ''
            };
            this.tasks.push(duplicate);
            this.saveData();
            this.triggerToast('Task Replicated', 'Spawned double-instance of record.');
        },

        moveTaskToWorkspace(taskId, targetWorkspaceId) {
            const task = this.tasks.find(t => t.id === taskId);
            const targetWs = this.workspaces.find(w => w.id === targetWorkspaceId);
            if (task && targetWs) {
                task.workspaceId = targetWorkspaceId;
                task.groupId = targetWs.groups.length > 0 ? targetWs.groups[0].id : '';
                this.saveData();
                this.triggerToast('Trans-Workspace Route', `Task routed to '${targetWs.name}'`);
            }
        },

        cloneNote(noteId) {
            const orig = this.notes.find(n => n.id === noteId);
            if (!orig) return;
            const duplicate = {
                id: Date.now(),
                workspaceId: orig.workspaceId,
                groupId: orig.groupId || '',
                title: orig.title ? orig.title + ' (Copy)' : 'Untitled Document (Copy)',
                content: orig.content || '',
                isPinned: orig.isPinned,
                lastEdited: new Date().toISOString()
            };
            this.notes.unshift(duplicate);
            this.activeNoteId = duplicate.id;
            this.saveData();
            this.triggerToast('Note Cloned', 'Double node mapped.');
        },

        moveNoteToWorkspace(noteId, targetWorkspaceId) {
            const note = this.notes.find(n => n.id === noteId);
            const targetWs = this.workspaces.find(w => w.id === targetWorkspaceId);
            if (note && targetWs) {
                note.workspaceId = targetWorkspaceId;
                note.groupId = '';
                this.saveData();
                if (this.activeNoteId === noteId) {
                    this.activeWorkspaceId = targetWorkspaceId;
                }
                this.triggerToast('Note Ported', `Relocated document to '${targetWs.name}'.`);
            }
        },

        selectWorkspace(id) {
            this.activeWorkspaceId = id;
        },

        downloadImportTemplate(type = 'workspace') {
            const templates = {
                workspace: {
                    schema: 'notes_os_workspace_template',
                    exportedAt: '2026-06-04T00:00:00.000Z',
                    workspace: {
                        name: 'Imported Workspace Example',
                        icon: '📥',
                        color: '#0070f3',
                        groups: [
                            { id: 'g-backlog', name: 'Backlog', color: '#71717a' },
                            { id: 'g-progress', name: 'In Progress', color: '#3b82f6' },
                            { id: 'g-done', name: 'Done', color: '#10b981' }
                        ]
                    },
                    tasks: [
                        {
                            title: 'Example task from import template',
                            done: false,
                            priority: 'medium',
                            dueDate: '',
                            description: '<p>Task description supports rich text HTML.</p>',
                            groupId: 'g-backlog'
                        }
                    ],
                    notes: [
                        {
                            title: 'Imported note example',
                            content: '<h2>Imported Heading</h2><p>Write your content here.</p><pre><code>&lt;div&gt;Code sample&lt;/div&gt;</code></pre>',
                            isPinned: false
                        }
                    ]
                },
                minimal: {
                    schema: 'notes_os_workspace_template',
                    exportedAt: '2026-06-04T00:00:00.000Z',
                    workspace: {
                        name: 'Minimal Workspace',
                        icon: '🗂️',
                        color: '#64748b',
                        groups: [
                            { id: 'g-default', name: 'General', color: '#64748b' }
                        ]
                    },
                    tasks: [],
                    notes: []
                }
            };

            const payload = templates[type] || templates.workspace;
            const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
            const dlAnchor = document.createElement('a');
            dlAnchor.setAttribute('href', dataStr);
            dlAnchor.setAttribute('download', `notes-os-import-template-${type}.json`);
            document.body.appendChild(dlAnchor);
            dlAnchor.click();
            document.body.removeChild(dlAnchor);
            this.triggerToast('Template Downloaded', 'Import reference template downloaded.');
        },

        // --- IMPORT PRESET LOGIC ---
        importTemplateWorkspace(tmpl) {
            const wsId = 'ws-' + Date.now();
            const grpMap = {};
            const finalGroups = [];

            // Add groups
            tmpl.groups.forEach((g, idx) => {
                const newGrpId = 'g-' + Date.now() + '-' + idx;
                grpMap[g.id] = newGrpId;
                finalGroups.push({
                    id: newGrpId,
                    name: g.name,
                    color: g.color
                });
            });

            // Create target workspace
            this.workspaces.push({
                id: wsId,
                name: tmpl.name,
                icon: tmpl.icon,
                color: tmpl.color,
                groups: finalGroups
            });

            // Insert tasks
            tmpl.tasks.forEach(t => {
                this.tasks.push({
                    id: Date.now() + Math.random(),
                    workspaceId: wsId,
                    groupId: grpMap[t.groupId] || finalGroups[0].id,
                    title: t.title,
                    done: false,
                    priority: t.priority,
                    dueDate: t.dueDate,
                    description: t.description || ""
                });
            });

            // Insert notes
            tmpl.notes.forEach(n => {
                this.notes.push({
                    id: Date.now() + Math.random(),
                    workspaceId: wsId,
                    title: n.title,
                    content: n.content,
                    isPinned: n.isPinned || false,
                    lastEdited: new Date().toISOString()
                });
            });

            this.activeWorkspaceId = wsId;
            this.saveData();
            this.triggerToast('Template Configured', `'${tmpl.name}' has been created with items.`);
        },

        // --- EXPORT/IMPORT JSON ENGINES ---
        exportActiveWorkspace() {
            const ws = this.activeWorkspace;
            if (!ws) return;

            const wsTasks = this.tasks.filter(t => t.workspaceId === ws.id);
            const wsNotes = this.notes.filter(n => n.workspaceId === ws.id);

            const bundlePayload = {
                schema: "notes_os_workspace_template",
                exportedAt: new Date().toISOString(),
                workspace: {
                    name: ws.name,
                    icon: ws.icon,
                    color: ws.color,
                    groups: ws.groups
                },
                tasks: wsTasks.map(t => ({
                    title: t.title,
                    done: t.done,
                    priority: t.priority,
                    dueDate: t.dueDate,
                    description: t.description,
                    groupId: t.groupId // mapped on import
                })),
                notes: wsNotes.map(n => ({
                    title: n.title,
                    content: n.content,
                    isPinned: n.isPinned
                }))
            };

            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(bundlePayload, null, 2));
            const dlAnchor = document.createElement('a');
            dlAnchor.setAttribute("href", dataStr);
            dlAnchor.setAttribute("download", `workspace-${ws.name.replace(/\s+/g, '-').toLowerCase()}.json`);
            document.body.appendChild(dlAnchor);
            dlAnchor.click();
            document.body.removeChild(dlAnchor);
            this.triggerToast('Workspace Exported', 'Downloaded template file successfully.');
        },

        handleJSONImport(event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    if (data.schema !== "notes_os_workspace_template" || !data.workspace) {
                        alert('Unrecognized templates format. Cannot safely map dependencies.');
                        return;
                    }

                    // Map it like a workspaceTemplate preset imports
                    const wsId = 'ws-imported-' + Date.now();
                    const wsColor = data.workspace.color || '#0070f3';
                    const grpMap = {};
                    const finalGroups = [];

                    data.workspace.groups.forEach((g, idx) => {
                        const newGrpId = 'g-imp-' + Date.now() + '-' + idx;
                        grpMap[g.id] = newGrpId;
                        finalGroups.push({
                            id: newGrpId,
                            name: g.name,
                            color: g.color || '#71717a'
                        });
                    });

                    this.workspaces.push({
                        id: wsId,
                        name: data.workspace.name + " (Imported)",
                        icon: data.workspace.icon || "📥",
                        color: wsColor,
                        groups: finalGroups
                    });

                    if (data.tasks) {
                        data.tasks.forEach(t => {
                            this.tasks.push({
                                id: Date.now() + Math.random(),
                                workspaceId: wsId,
                                groupId: grpMap[t.groupId] || finalGroups[0].id,
                                title: t.title,
                                done: t.done || false,
                                priority: t.priority || 'medium',
                                dueDate: t.dueDate || "",
                                description: t.description || ""
                            });
                        });
                    }

                    if (data.notes) {
                        data.notes.forEach(n => {
                            this.notes.push({
                                id: Date.now() + Math.random(),
                                workspaceId: wsId,
                                title: n.title,
                                content: n.content || "",
                                isPinned: n.isPinned || false,
                                lastEdited: new Date().toISOString()
                            });
                        });
                    }

                    this.activeWorkspaceId = wsId;
                    this.saveData();
                    this.triggerToast('Import Completed', 'Loaded custom workspace safely.');
                } catch (err) {
                    alert('Syntax error writing JSON inputs. Verify file integrity.');
                }
            };
            reader.readAsText(file);
            event.target.value = ''; // Reset slot
        },

        // --- GROUP CONSTRUCTS ---
        addGroup() {
            if (!this.ensureWorkspace('Adding a column')) return;
            if (!this.newGroupName.trim()) return;
            const ws = this.activeWorkspace;
            if (ws) {
                const id = 'g-' + Date.now();
                ws.groups.push({
                    id,
                    name: this.newGroupName.trim(),
                    color: '#' + Math.floor(Math.random() * 16777215).toString(16)
                });
                this.newGroupName = '';
                this.showAddGroupInline = false;
                this.saveData();
                this.triggerToast('Task Group Appended', 'New status bucket added to board.');
            }
        },

        deleteGroup(groupId) {
            const ws = this.activeWorkspace;
            if (!ws) return;

            if (confirm(`Empty status group? Tasks inside will be categorized to remaining columns.`)) {
                ws.groups = ws.groups.filter(g => g.id !== groupId);

                const remainingGroupId = ws.groups.length > 0 ? ws.groups[0].id : null;
                if (remainingGroupId) {
                    this.tasks.forEach(t => {
                        if (t.workspaceId === this.activeWorkspaceId && t.groupId === groupId) {
                            t.groupId = remainingGroupId;
                        }
                    });
                } else {
                    this.tasks = this.tasks.filter(t => !(t.workspaceId === this.activeWorkspaceId && t.groupId === groupId));
                }

                this.saveData();
                this.triggerToast('Group Removed', 'Purged task container safely.');
            }
        },

        updateGroupTitle(groupId, newName) {
            const ws = this.activeWorkspace;
            if (ws && newName.trim()) {
                const group = ws.groups.find(g => g.id === groupId);
                if (group) {
                    group.name = newName.trim();
                    this.saveData();
                }
            }
        },

        clearDoneTasksInGroup(groupId) {
            this.tasks = this.tasks.filter(t => !(t.workspaceId === this.activeWorkspaceId && t.groupId === groupId && t.done));
            this.saveData();
            this.triggerToast('Columns Cleared', 'All completed tasks within column swept.');
        },


        // --- TASKS PIPELINES ---
        addTask(groupId) {
            if (!this.ensureWorkspace('Creating a task')) return;
            const title = this.newTaskTitle[groupId] || '';
            if (!title.trim()) return;

            const newTaskObj = {
                id: Date.now(),
                workspaceId: this.activeWorkspaceId,
                groupId: groupId,
                title: title.trim(),
                done: false,
                priority: this.newTaskPriority || 'medium',
                dueDate: this.newTaskDueDate || '',
                description: ''
            };

            this.tasks.push(newTaskObj);
            this.newTaskTitle[groupId] = '';
            this.newTaskDueDate = '';
            this.newTaskPriority = 'medium';

            this.saveData();
            this.triggerToast('Task Created', 'Added new record.');
        },

        deleteTask(id) {
            this.tasks = this.tasks.filter(t => t.id !== id);
            if (this.editingTaskId === id) this.editingTaskId = null;
            this.saveData();
            this.triggerToast('Task Erased', 'Command record terminated.');
        },

        getTasksByGroup(groupId) {
            let filtered = this.tasks.filter(t => t.workspaceId === this.activeWorkspaceId && t.groupId === groupId);
            if (this.searchQuery) {
                const q = this.searchQuery.toLowerCase();
                filtered = filtered.filter(t =>
                    (t.title && t.title.toLowerCase().includes(q)) ||
                    (t.priority && t.priority.includes(q))
                );
            }
            return filtered.sort((a, b) => {
                // Done tasks go to the bottom of the column
                if (a.done !== b.done) return a.done ? 1 : -1;

                // Sort by positionOrder if it exists
                const posA = a.positionOrder !== undefined ? a.positionOrder : 99999;
                const posB = b.positionOrder !== undefined ? b.positionOrder : 99999;
                if (posA !== posB) return posA - posB;

                // Fallback to priority weights
                const weights = { urgent: 4, high: 3, medium: 2, low: 1 };
                return (weights[b.priority] || 0) - (weights[a.priority] || 0);
            });
        },

        handleDragStart(event, taskId) {
            this.draggedTaskId = taskId;
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', taskId);
        },

        handleDragEnd(event) {
            this.draggedTaskId = null;
            this.draggedOverGroupId = null;
            this.draggedOverTaskId = null;
        },

        handleDragOver(event, groupId, targetTaskId = null) {
            event.preventDefault();
            this.draggedOverGroupId = groupId;

            if (targetTaskId && targetTaskId !== this.draggedTaskId) {
                this.draggedOverTaskId = targetTaskId;

                // Calculate if moving cursor above or below target card's middle
                const cardEl = document.getElementById('task-card-' + targetTaskId);
                if (cardEl) {
                    const rect = cardEl.getBoundingClientRect();
                    const relativeY = event.clientY - rect.top;
                    this.draggedOverTaskPosition = relativeY < (rect.height / 2) ? 'above' : 'below';
                }
            } else {
                this.draggedOverTaskId = null;
            }
        },

        handleDragLeaveGroup(event, groupId) {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                if (this.draggedOverGroupId === groupId) {
                    this.draggedOverGroupId = null;
                }
            }
        },

        handleDrop(event, targetGroupId) {
            event.preventDefault();
            const taskId = this.draggedTaskId;
            if (!taskId) return;

            const tIdx = this.tasks.findIndex(t => t.id === taskId);
            if (tIdx === -1) return;

            const taskObj = this.tasks[tIdx];
            const oldGroupId = taskObj.groupId;

            // Shift group ID
            taskObj.groupId = targetGroupId;

            // Resequence: if dropped over a specific card
            if (this.draggedOverTaskId && this.draggedOverTaskId !== taskId) {
                // Get all active tasks for target group (excluding our dragged task for sorting purposes)
                const otherTasks = this.tasks.filter(t =>
                    t.workspaceId === this.activeWorkspaceId &&
                    t.groupId === targetGroupId &&
                    t.id !== taskId
                ).sort((a, b) => {
                    const posA = a.positionOrder !== undefined ? a.positionOrder : 99999;
                    const posB = b.positionOrder !== undefined ? b.positionOrder : 99999;
                    if (posA !== posB) return posA - posB;
                    const weights = { urgent: 4, high: 3, medium: 2, low: 1 };
                    return (weights[b.priority] || 0) - (weights[a.priority] || 0);
                });

                // Find index to slice in
                const targetIdx = otherTasks.findIndex(t => t.id === this.draggedOverTaskId);
                if (targetIdx !== -1) {
                    const insertIdx = this.draggedOverTaskPosition === 'above' ? targetIdx : targetIdx + 1;
                    otherTasks.splice(insertIdx, 0, taskObj);
                } else {
                    otherTasks.push(taskObj);
                }

                // Apply sequentially updated orders to these tasks
                otherTasks.forEach((t, i) => {
                    t.positionOrder = (i + 1);
                });

            } else {
                // Just dropped generally in the pane: push to the last position
                const otherTasks = this.tasks.filter(t =>
                    t.workspaceId === this.activeWorkspaceId &&
                    t.groupId === targetGroupId &&
                    t.id !== taskId
                ).sort((a, b) => {
                    const posA = a.positionOrder !== undefined ? a.positionOrder : 99999;
                    const posB = b.positionOrder !== undefined ? b.positionOrder : 99999;
                    if (posA !== posB) return posA - posB;
                    const weights = { urgent: 4, high: 3, medium: 2, low: 1 };
                    return (weights[b.priority] || 0) - (weights[a.priority] || 0);
                });

                otherTasks.push(taskObj);
                otherTasks.forEach((t, i) => {
                    t.positionOrder = (i + 1);
                });
            }

            // Also resequence original group tasks if it was different
            if (oldGroupId !== targetGroupId) {
                const oldGroupTasks = this.tasks.filter(t =>
                    t.workspaceId === this.activeWorkspaceId &&
                    t.groupId === oldGroupId
                ).sort((a, b) => {
                    const posA = a.positionOrder !== undefined ? a.positionOrder : 99999;
                    const posB = b.positionOrder !== undefined ? b.positionOrder : 99999;
                    if (posA !== posB) return posA - posB;
                    const weights = { urgent: 4, high: 3, medium: 2, low: 1 };
                    return (weights[b.priority] || 0) - (weights[a.priority] || 0);
                });

                oldGroupTasks.forEach((t, i) => {
                    t.positionOrder = (i + 1);
                });
            }

            this.saveData();
            this.triggerToast('Pipeline Realigned', 'Fluid connection mapped to columns.');
            this.handleDragEnd(event);
        },

        toggleTaskDone(task) {
            task.done = !task.done;
            this.saveData();
            if (task.done) {
                this.triggerToast('Task Finished', `Completed: ${task.title}`);
            }
        },

        moveTaskGroup(taskId, newGroupId) {
            const task = this.tasks.find(t => t.id === taskId);
            if (task) {
                const oldGroupId = task.groupId;
                task.groupId = newGroupId;

                // Add positionOrder to the end of target group
                const targetTasks = this.tasks.filter(t => t.workspaceId === this.activeWorkspaceId && t.groupId === newGroupId);
                task.positionOrder = targetTasks.length + 1;

                this.saveData();
                this.triggerToast('Task Transferred', `Pushed task state.`);
            }
        },

        updateResponsiveState() {
            this.screenWidth = window.innerWidth;
            this.isMobile = window.innerWidth < 768;
            if (!this.isMobile) {
                // If sliding out to desktop, close mobile drawer overlays
                this.sidebarMobileOpen = false;
            }
        },

        setTaskPriority(taskId, prio) {
            const task = this.tasks.find(t => t.id === taskId);
            if (task) {
                task.priority = prio;
                this.saveData();
                this.triggerToast('Priority Adjusted', `Locked priority parameters.`);
            }
        },


        // --- NOTES PERSISTENCY ---
        selectFirstNoteOfWorkspace() {
            const wsNotes = this.filteredNotes();
            if (wsNotes.length > 0) {
                this.selectNote(wsNotes[0].id, false);
            } else {
                this.activeNoteId = null;
            }
        },

        selectNote(noteId, forceRemount = false) {
            if (!noteId) {
                this.activeNoteId = null;
                return;
            }

            if (forceRemount && this.activeNoteId === noteId) {
                const id = noteId;
                this.activeNoteId = null;
                this.$nextTick(() => {
                    this.activeNoteId = id;
                });
                return;
            }

            this.activeNoteId = noteId;
        },

        createNewNote() {
            if (!this.ensureWorkspace('Creating a note')) return;
            const newNote = {
                id: Date.now(),
                workspaceId: this.activeWorkspaceId,
                groupId: '',
                title: '',
                content: '',
                isPinned: false,
                lastEdited: new Date().toISOString()
            };
            this.notes.unshift(newNote);
            this.selectNote(newNote.id, false);
            this.saveData();
        },

        deleteNote(id) {
            this.notes = this.notes.filter(n => n.id !== id);
            if (this.activeNoteId === id) {
                this.selectFirstNoteOfWorkspace();
            }
            this.saveData();
            this.triggerToast('Document Purged', 'Decentralized text node wiped.');
        },

        togglePin(note) {
            note.isPinned = !note.isPinned;
            this.saveData();
        },

        // --- GLOBAL SEARCH ENGINE ---
        getGlobalSearchResults() {
            if (!this.searchQuery || this.searchQuery.trim().length === 0) {
                return { workspaces: [], tasks: [], notes: [] };
            }
            const q = this.searchQuery.toLowerCase();

            const matchedWorkspaces = this.workspaces.filter(w =>
                (w.name && w.name.toLowerCase().includes(q))
            );

            const matchedTasks = this.tasks.filter(t =>
                (t.title && t.title.toLowerCase().includes(q)) ||
                (t.description && t.description.toLowerCase().includes(q))
            );

            const matchedNotes = this.notes.filter(n =>
                (n.title && n.title.toLowerCase().includes(q)) ||
                (n.content && n.content.toLowerCase().includes(q))
            );

            return {
                workspaces: matchedWorkspaces.slice(0, 5),
                tasks: matchedTasks.slice(0, 8),
                notes: matchedNotes.slice(0, 8)
            };
        },

        jumpToSearchResult(type, item) {
            if (type === 'workspace') {
                this.activeWorkspaceId = item.id;
            } else if (type === 'task') {
                this.activeWorkspaceId = item.workspaceId;
                this.editingTaskId = item.id;
            } else if (type === 'note') {
                this.activeWorkspaceId = item.workspaceId;
                this.selectNote(item.id, false);
            }
            this.searchQuery = ''; // Clear search bar upon execution
            this.triggerToast('Inter-Workspace Jump', `Navigated seamlessly to selected index.`);
        },

        filteredNotes() {
            let list = this.notes.filter(n => n.workspaceId === this.activeWorkspaceId);

            // Filter by tabs/categories
            if (this.notesFilterTab === 'pinned') {
                list = list.filter(n => n.isPinned);
            } else if (this.notesFilterTab === 'grouped') {
                list = list.filter(n => n.groupId && n.groupId.trim() !== '');
            }

            if (this.searchQuery) {
                const q = this.searchQuery.toLowerCase();
                list = list.filter(n =>
                    (n.title && n.title.toLowerCase().includes(q)) ||
                    (n.content && n.content.toLowerCase().includes(q))
                );
            }
            return list.sort((a, b) => {
                if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
                return new Date(b.lastEdited) - new Date(a.lastEdited);
            });
        },


        // --- UTILITIES / MISC ---
        getPriorityColor(priority) {
            const clr = {
                low: 'text-zinc-400 bg-zinc-100 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800',
                medium: 'text-amber-500 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/30',
                high: 'text-orange-500 bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-900/30',
                urgent: 'text-red-500 bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/30'
            };
            return clr[priority] || clr['medium'];
        },

        formatShortDate(dateStr) {
            if (!dateStr) return '';
            const date = new Date(dateStr);
            if (isNaN(date)) return '';
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        },

        isOverdue(dateStr) {
            if (!dateStr) return false;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const due = new Date(dateStr);
            due.setHours(0, 0, 0, 0);
            return due < today;
        },

        getUrgentTasksCount() {
            return this.tasks.filter(t =>
                t.workspaceId === this.activeWorkspaceId &&
                !t.done &&
                (t.priority === 'urgent' || this.isOverdue(t.dueDate))
            ).length;
        },

        // --- PROGRESS & METERS ---
        getWorkspaceTaskProgress(ws) {
            const wsTasks = this.tasks.filter(t => t.workspaceId === ws.id);
            if (wsTasks.length === 0) return 0;
            const done = wsTasks.filter(t => t.done).length;
            return Math.round((done / wsTasks.length) * 100);
        },

        getWorkspaceActiveTasksCount(ws) {
            return this.tasks.filter(t => t.workspaceId === ws.id && !t.done).length;
        },

        getStorageSize() {
            try {
                const str = localStorage.getItem('notes_os_db') || '';
                const sizeInKBs = (str.length * 2) / 1024;
                return sizeInKBs.toFixed(2) + ' KB';
            } catch (e) {
                return '0.00 KB';
            }
        },

        getWordCount(note) {
            if (!note || !note.content) return 0;
            const cleanText = note.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            return cleanText ? cleanText.split(' ').length : 0;
        },

        getNotesByGroup(groupId) {
            return this.notes.filter(n => n.workspaceId === this.activeWorkspaceId && n.groupId === groupId);
        },

        startResize(e) {
            this.isResizing = true;
            const startX = e.clientX;
            const startWidth = this.notesWidth;

            const doResize = (moveEvent) => {
                if (!this.isResizing) return;
                // notes panel is on the right, so dragging left (decreasing clientX) must INCREASE width
                const deltaX = moveEvent.clientX - startX;
                let newWidth = startWidth - deltaX;
                if (newWidth < 250) newWidth = 250;
                if (newWidth > window.innerWidth - 320) newWidth = window.innerWidth - 320;
                this.notesWidth = newWidth;
                localStorage.setItem('notes_os_pane_width', newWidth);
            };

            const stopResize = () => {
                this.isResizing = false;
                window.removeEventListener('mousemove', doResize);
                window.removeEventListener('mouseup', stopResize);
            };

            window.addEventListener('mousemove', doResize);
            window.addEventListener('mouseup', stopResize);
        },

        backupFullDatabase() {
            const payload = {
                schema: "notes_os_full_database_backup",
                exportedAt: new Date().toISOString(),
                workspaces: this.workspaces,
                tasks: this.tasks,
                notes: this.notes
            };
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload, null, 2));
            const dlAnchor = document.createElement('a');
            dlAnchor.setAttribute("href", dataStr);
            dlAnchor.setAttribute("download", `notes-os-full-backup-${new Date().toISOString().split('T')[0]}.json`);
            document.body.appendChild(dlAnchor);
            dlAnchor.click();
            document.body.removeChild(dlAnchor);
            this.triggerToast('Database Backup saved', 'Entire data snapshot downloaded.');
        },

        restoreFullDatabase(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    if (data.schema !== "notes_os_full_database_backup") {
                        alert('Unrecognized schema. Verify database JSON backup.');
                        return;
                    }
                    if (confirm('Warning: This will overwrite ALL workspaces, tasks, and documents in current session. Overwrite files?')) {
                        this.workspaces = data.workspaces || [];
                        this.tasks = data.tasks || [];
                        this.notes = data.notes || [];
                        if (this.workspaces.length > 0) {
                            this.activeWorkspaceId = this.workspaces[0].id;
                        } else {
                            this.activeWorkspaceId = null;
                        }
                        this.saveData();
                        this.selectFirstNoteOfWorkspace();
                        this.triggerToast('System Restored', 'Successfully loaded entire database backup.');
                    }
                } catch (err) {
                    alert('Syntax error reading backup file.');
                }
            };
            reader.readAsText(file);
            event.target.value = '';
        },

        executeSystemCleanup() {
            if (!this.cleanupOptions.local && !this.cleanupOptions.remote) {
                this.triggerToast('Cleanup Aborted', 'Select at least one deletion vector (Local or Cloud).');
                return;
            }

            if (!confirm('CRITICAL ACTION WARNING: Proceeding will permanently erase selected databases. Restore options are unavailable without standard offline backups. Proceed?')) {
                return;
            }

            let remotePromise = Promise.resolve();

            if (this.cleanupOptions.remote && this.auth.isAuthenticated) {
                this.isLoadingData = true;
                remotePromise = fetch('api.php?action=purge_state')
                    .then(r => r.json())
                    .then(res => {
                        this.isLoadingData = false;
                        if (res.error) {
                            throw new Error(res.error);
                        } else {
                            this.triggerToast('Cloud Records Erased', res.message);
                        }
                    })
                    .catch(err => {
                        this.isLoadingData = false;
                        this.triggerToast('Cloud Deletion Refused', err.message);
                        throw err;
                    });
            }

            remotePromise.then(() => {
                if (this.cleanupOptions.local) {
                    // Erase local keys
                    localStorage.removeItem('notes_os_db');
                    localStorage.removeItem('notes_os_theme');
                    localStorage.removeItem('notes_os_sys24');
                    localStorage.removeItem('notes_os_pane_width');

                    // Reset layout state structures
                    this.currentTheme = 'vercel-dark';
                    this.isDark = true;
                    this.system24Config = {
                        color1: '#39ff14',
                        color2: '#00f0ff',
                        isGradient: false,
                        preset: 'matrix'
                    };
                    this.notesWidth = 384;

                    // Fully erase work variables to achieve an absolute blank layout on cleanup
                    this.workspaces = [];
                    this.tasks = [];
                    this.notes = [];
                    this.activeWorkspaceId = null;
                    this.activeNoteId = null;

                    this.saveData(); // Writes blank datasets to local storage and syncs to cloud if checked
                    this.triggerToast('System Reset Complete', 'All environments completely cleared. You now have an absolute blank canvas.');
                }
                this.showCleanupModal = false;
            }).catch(err => {
                console.error('[Cleanup] Execution halted:', err);
            });
        },

        triggerToast(title, message) {
            const id = Date.now();
            this.toasts.push({ id, title, message });
            setTimeout(() => {
                this.toasts = this.toasts.filter(t => t.id !== id);
            }, 3500);
        }
    };
};
