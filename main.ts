import { App, Editor, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, WorkspaceLeaf, MarkdownPostProcessorContext, EditorPosition, MarkdownRenderChild } from 'obsidian';
import { TaskPaperParser, TaskPaperDocument, TaskPaperItem } from './taskpaper-parser';
import { MarkdownConverter } from './markdown-converter';

interface TaskPaperSettings {
    doingFilePath: string;
    autoCreateDoingFile: boolean;
    autoOpenInReadingView: boolean;
}

const DEFAULT_SETTINGS: TaskPaperSettings = {
    doingFilePath: 'Doing.md',
    autoCreateDoingFile: true,
    autoOpenInReadingView: true
}

class TaskPaperRenderChild extends MarkdownRenderChild {
    private plugin: TaskPaperPlugin;
    private content: string;
    private sourcePath: string;

    constructor(containerEl: HTMLElement, plugin: TaskPaperPlugin, content: string, sourcePath: string) {
        super(containerEl);
        this.plugin = plugin;
        this.content = content;
        this.sourcePath = sourcePath;
    }

    onload() {
        this.renderTaskPaper();
    }

    private async renderTaskPaper() {
        try {
            const doc = TaskPaperParser.parse(this.content);
            
            if (doc.items.length > 0) {
                this.containerEl.empty();
                this.plugin.renderTaskPaperDocument(doc, this.containerEl, this.sourcePath);
            }
        } catch (error) {
            console.error('Error rendering TaskPaper content:', error);
        }
    }
}

export default class TaskPaperPlugin extends Plugin {
    settings: TaskPaperSettings;
    private processedFiles: Set<string> = new Set();

    async onload() {
        await this.loadSettings();

        // Add ribbon icon to sidebar
        this.addRibbonIcon('checkmark', 'Open Doing file', (evt: MouseEvent) => {
            this.openDoingFile();
        });

        this.addCommand({
            id: 'open-doing-file',
            name: 'Open Doing file',
            callback: () => {
                this.openDoingFile();
            }
        });

        this.addCommand({
            id: 'toggle-task-done',
            name: 'Toggle task done status',
            editorCallback: (editor: Editor) => {
                this.toggleTaskDone(editor);
            }
        });

        this.addCommand({
            id: 'add-task-tag',
            name: 'Add tag to current line',
            editorCallback: (editor: Editor) => {
                this.addTaskTag(editor);
            }
        });

        this.addCommand({
            id: 'add-due-date',
            name: 'Add due date to current line',
            editorCallback: (editor: Editor) => {
                this.addDueDate(editor);
            }
        });

        this.addCommand({
            id: 'add-new-task',
            name: 'Add new task to Doing file',
            callback: () => {
                this.addNewTask();
            }
        });

        this.addCommand({
            id: 'switch-to-reading-view',
            name: 'Switch Doing file to reading view',
            checkCallback: (checking: boolean) => {
                const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
                const isDoingFile = activeView?.file && this.isDoingFile(activeView.file.path);
                
                if (checking) {
                    return !!isDoingFile;
                }
                
                if (isDoingFile && activeView?.file) {
                    this.setReadingView(activeView.file);
                }
                return true;
            }
        });

        this.registerMarkdownPostProcessor(async (el, ctx) => {
            if (this.isDoingFile(ctx.sourcePath)) {
                await this.processTaskPaperContent(el, ctx);
            }
        });


        this.addSettingTab(new TaskPaperSettingTab(this.app, this));

        if (this.settings.autoCreateDoingFile) {
            this.ensureDoingFileExists();
        }

        this.app.workspace.on('file-open', (file) => {
            if (file && this.isDoingFile(file.path) && this.settings.autoOpenInReadingView) {
                this.setReadingView(file);
            }
        });
    }

    private async ensureDoingFileExists() {
        const file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
        if (!file) {
            const defaultContent = `# Doing

Current:

Next:

Later:

Done:
`;
            await this.app.vault.create(this.settings.doingFilePath, defaultContent);
            new Notice('Created Doing.md file');
        }
    }

    private async openDoingFile() {
        let file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
        
        if (!file) {
            await this.ensureDoingFileExists();
            file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
        }

        if (file instanceof TFile) {
            const leaf = this.app.workspace.getLeaf(false);
            await leaf.openFile(file);
        }
    }

    private async addNewTask() {
        const taskText = prompt('Enter new task:');
        if (!taskText) return;

        let file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
        
        if (!file) {
            await this.ensureDoingFileExists();
            file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
        }

        if (file instanceof TFile) {
            const content = await this.app.vault.read(file);
            const lines = content.split('\n');
            
            let insertIndex = -1;
            for (let i = 0; i < lines.length; i++) {
                if (lines[i].trim() === 'Current:') {
                    insertIndex = i + 1;
                    break;
                }
            }

            if (insertIndex !== -1) {
                while (insertIndex < lines.length && lines[insertIndex].trim() !== '' && !lines[insertIndex].startsWith('#')) {
                    insertIndex++;
                }
                lines.splice(insertIndex, 0, `- ${taskText}`);
                await this.app.vault.modify(file, lines.join('\n'));
                new Notice('Task added to Doing file');
            }
        }
    }


    private toggleTaskDone(editor: Editor) {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        
        if (line.includes('- ')) {
            let newLine: string;
            if (line.includes('@done')) {
                newLine = line.replace(/@done(?:\([^)]*\))?/g, '').trim();
            } else {
                const today = new Date().toISOString().split('T')[0];
                newLine = `${line} @done(${today})`;
            }
            editor.setLine(cursor.line, newLine);
        }
    }

    private addTaskTag(editor: Editor) {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        
        const tagName = prompt('Enter tag name:');
        if (tagName) {
            const tagValue = prompt('Enter tag value (optional):');
            const tag = tagValue ? `@${tagName}(${tagValue})` : `@${tagName}`;
            const newLine = `${line} ${tag}`;
            editor.setLine(cursor.line, newLine);
        }
    }

    private addDueDate(editor: Editor) {
        const cursor = editor.getCursor();
        const line = editor.getLine(cursor.line);
        
        const dateStr = prompt('Enter due date (YYYY-MM-DD):');
        if (dateStr) {
            const newLine = line.replace(/@due(?:\([^)]*\))?/g, '').trim() + ` @due(${dateStr})`;
            editor.setLine(cursor.line, newLine);
        }
    }

    private formatAsTaskPaper(editor: Editor) {
        const selection = editor.getSelection();
        if (!selection) return;

        const lines = selection.split('\n');
        const formattedLines = lines.map(line => {
            const trimmed = line.trim();
            if (trimmed === '') return line;
            
            if (trimmed.endsWith(':')) {
                return line;
            } else if (!trimmed.startsWith('- ')) {
                const indent = line.match(/^\s*/)?.[0] || '';
                return `${indent}- ${trimmed}`;
            }
            return line;
        });
        
        editor.replaceSelection(formattedLines.join('\n'));
    }

    private isDoingFile(filePath: string): boolean {
        if (!filePath) return false;
        const normalizedPath = filePath.replace(/\\/g, '/');
        const normalizedDoingPath = this.settings.doingFilePath.replace(/\\/g, '/');
        return normalizedPath === normalizedDoingPath || 
               normalizedPath.endsWith('/' + normalizedDoingPath) ||
               normalizedPath.endsWith('\\' + normalizedDoingPath);
    }

    private async processTaskPaperContent(el: HTMLElement, ctx: MarkdownPostProcessorContext) {
        
        try {
            // Get the raw file content
            const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
            if (!(file instanceof TFile)) return;
            
            const rawContent = await this.app.vault.read(file);
            
            // Only process if this is TaskPaper content
            if (!this.isTaskPaperContent(rawContent)) {
                return;
            }
            
            // Debug: log what we're processing
            console.log('Processing element:', el.tagName, el.classList.toString());
            console.log('Element content:', el.textContent?.substring(0, 100));
            
            // Only process the element with substantial TaskPaper content, not just headers
            const allText = el.textContent || '';
            const hasSubstantialContent = allText.length > 50 && this.containsTaskPaperPatterns(allText);
            
            if (hasSubstantialContent) {
                // Check if we've already processed this file in this render cycle
                const fileKey = `${ctx.sourcePath}-${Date.now()}`;
                if (this.processedFiles.has(ctx.sourcePath)) {
                    console.log('File already processed, skipping');
                    return;
                }
                
                this.processedFiles.add(ctx.sourcePath);
                
                // Clear the processed files after a short delay for the next render cycle
                setTimeout(() => {
                    this.processedFiles.delete(ctx.sourcePath);
                }, 1000);
                
                console.log('Processing main content, hiding other elements');
                
                // Find and hide all sibling elements that might contain duplicate content
                const parent = el.parentElement;
                if (parent) {
                    Array.from(parent.children).forEach(child => {
                        if (child !== el && child.textContent) {
                            const childText = child.textContent.trim();
                            // Hide elements that contain just headers or partial TaskPaper content
                            if (childText.endsWith(':') || childText.includes('Currently') || childText.includes('Archive')) {
                                (child as HTMLElement).style.display = 'none';
                            }
                        }
                    });
                }
                
                // Create a container for our custom rendering
                const container = document.createElement('div');
                
                // Replace all content with our container
                el.empty();
                el.appendChild(container);
                
                // Add our custom render child
                ctx.addChild(new TaskPaperRenderChild(container, this, rawContent, ctx.sourcePath));
            }
        } catch (error) {
            console.error('Error processing TaskPaper content:', error);
        }
    }
    
    private containsTaskPaperPatterns(text: string): boolean {
        return text.includes('@') && (text.includes(' - ') || text.includes(':'));
    }

    private isTaskPaperContent(content: string): boolean {
        const lines = content.split('\n').filter(line => line.trim());
        if (lines.length < 1) return false;
        
        // Look for TaskPaper patterns
        let hasProject = false;
        let hasTask = false;
        let hasTag = false;
        
        for (const line of lines) {
            // Projects end with colon (but not markdown headers)
            if (line.trim().endsWith(':') && !line.trim().startsWith('#')) {
                hasProject = true;
            }
            // Tasks start with dash and space (allowing for indentation)
            if (/^\s*-\s+/.test(line)) {
                hasTask = true;
            }
            // Tags like @done, @obsidian, etc.
            if (/@\w+(?:\([^)]*\))?/.test(line)) {
                hasTag = true;
            }
        }
        
        // Content is TaskPaper if it has projects and tasks, or if it has tags
        return (hasProject && hasTask) || hasTag;
    }

    renderTaskPaperDocument(doc: TaskPaperDocument, container: HTMLElement, sourcePath: string) {
        container.addClass('taskpaper-content');
        container.style.fontSize = 'var(--font-text-size)';
        container.style.lineHeight = 'var(--line-height-normal)';
        
        for (const item of doc.items) {
            const itemEl = container.createDiv('taskpaper-item');
            
            // Calculate proper indentation using logical tab levels
            let leftMargin = 0;
            
            if (item.type === 'note') {
                // Notes indented to align with tag spacing
                leftMargin = 25; // Smaller indent to match tag alignment
            } else {
                // Tasks and projects stay at the left margin (no indent)
                leftMargin = 0;
            }
            
            // Apply indentation for notes
            if (leftMargin > 0) {
                // Use CSS transform to force indentation (this method worked!)
                itemEl.style.transform = `translateX(${leftMargin}px)`;
                itemEl.style.position = 'relative';
                itemEl.style.display = 'block';
                itemEl.style.maxWidth = `calc(100% - ${leftMargin}px)`;
                itemEl.style.boxSizing = 'border-box';
            } else {
                itemEl.style.display = 'block';
                itemEl.style.margin = '0.25em 0';
            }
            
            if (item.type === 'project') {
                itemEl.addClass('taskpaper-project');
                const heading = itemEl.createEl('h3', { text: item.text });
                heading.style.color = 'var(--text-accent)';
                heading.style.fontWeight = 'bold';
                heading.style.margin = '0.5em 0 0.25em 0';
                heading.style.fontSize = '1.1em';
            } else if (item.type === 'task') {
                itemEl.addClass('taskpaper-task');
                
                const taskContainer = itemEl.createDiv();
                taskContainer.style.display = 'flex';
                taskContainer.style.alignItems = 'flex-start';
                taskContainer.style.gap = '0.5em';
                taskContainer.style.flexWrap = 'wrap';
                
                const checkbox = taskContainer.createEl('input', { type: 'checkbox' });
                checkbox.checked = item.done;
                checkbox.style.marginTop = '0.1em';
                checkbox.style.flexShrink = '0';
                
                const textContainer = taskContainer.createDiv();
                textContainer.style.flex = '1';
                textContainer.style.minWidth = '0';
                
                // Check if this is in an archived section (disable checkbox)
                const isArchived = this.isInArchivedSection(item);
                if (isArchived) {
                    checkbox.disabled = true;
                    checkbox.style.opacity = '0.5';
                } else {
                    checkbox.addEventListener('change', async () => {
                        // Use the current checked state directly
                        const isNowChecked = checkbox.checked;
                        
                        // Temporarily disable checkbox to prevent rapid clicking
                        checkbox.disabled = true;
                        
                        try {
                            await this.toggleTaskDoneInFile(item, isNowChecked, sourcePath);
                        } catch (error) {
                            // Revert checkbox state on error
                            checkbox.checked = !isNowChecked;
                            console.error('Failed to toggle task:', error);
                        } finally {
                            // Re-enable checkbox after a short delay
                            setTimeout(() => {
                                checkbox.disabled = false;
                            }, 200);
                        }
                    });
                }
                
                this.renderTextWithInlineTags(item.text, textContainer, item.done);
                if (item.done) {
                    textContainer.style.textDecoration = 'line-through';
                    textContainer.style.opacity = '0.6';
                }
                
                // Only render special tags (@done, etc.) in separate container
                if (Object.keys(item.tags).length > 0) {
                    const tagsContainer = textContainer.createDiv();
                    tagsContainer.style.marginTop = '0.25em';
                    this.renderTags(item.tags, tagsContainer);
                }
            } else {
                itemEl.addClass('taskpaper-note');
                const noteContainer = itemEl.createDiv();
                
                // Create a blockquote element for the note
                const blockquote = noteContainer.createEl('blockquote');
                blockquote.style.margin = '0.25em 0';
                blockquote.style.paddingLeft = '1em';
                blockquote.style.borderLeft = '4px solid var(--interactive-accent)';
                blockquote.style.background = 'var(--background-secondary)';
                blockquote.style.color = 'var(--text-muted)';
                blockquote.style.fontSize = '0.9em';
                blockquote.style.borderRadius = '4px';
                blockquote.style.padding = '0.5em 1em';
                blockquote.style.wordWrap = 'break-word';
                blockquote.style.overflowWrap = 'break-word';
                blockquote.style.maxWidth = '100%';
                blockquote.style.boxSizing = 'border-box';
                
                if (item.text.startsWith('- ')) {
                    // Render as bullet within quote
                    const listItem = blockquote.createEl('p');
                    listItem.style.margin = '0';
                    listItem.createSpan({ text: '• ' });
                    this.renderTextWithInlineTags(item.text.slice(2), listItem, item.done);
                } else {
                    // Regular note in quote
                    const paragraph = blockquote.createEl('p');
                    paragraph.style.margin = '0';
                    this.renderTextWithInlineTags(item.text, paragraph, item.done);
                }
                
                // Only render special tags (@done, etc.) in separate container
                if (Object.keys(item.tags).length > 0) {
                    const tagsContainer = noteContainer.createDiv();
                    tagsContainer.style.marginTop = '0.25em';
                    this.renderTags(item.tags, tagsContainer);
                }
            }
        }
    }

    private renderTextWithInlineTags(text: string, container: HTMLElement, isDone: boolean = false) {
        const tagRegex = /@(\w+)(?:\(([^)]*)\))?/g;
        let lastIndex = 0;
        let match;

        while ((match = tagRegex.exec(text)) !== null) {
            // Add text before the tag
            if (match.index > lastIndex) {
                const beforeText = text.substring(lastIndex, match.index);
                container.createSpan({ text: beforeText });
            }

            // Create clickable tag with consistent styling
            const tagName = match[1];
            const tagValue = match[2] || '';
            const tagEl = container.createSpan({ cls: 'taskpaper-inline-tag' });
            
            // Use same styling as separate tags
            tagEl.style.display = 'inline-block';
            tagEl.style.background = 'var(--tag-background)';
            tagEl.style.color = 'var(--tag-color)';
            tagEl.style.padding = '0.1em 0.3em';
            tagEl.style.borderRadius = '0.25em';
            tagEl.style.fontSize = '0.85em';
            tagEl.style.marginLeft = '0.25em';
            tagEl.style.marginRight = '0.25em';
            tagEl.style.fontWeight = '500';
            tagEl.style.cursor = 'pointer';
            tagEl.style.userSelect = 'none';
            
            // Use # prefix instead of @ for consistency
            tagEl.setText(`#${tagName}${tagValue ? `/${tagValue}` : ''}`);
            
            // Add strikethrough if item is done
            if (isDone) {
                tagEl.style.textDecoration = 'line-through';
                tagEl.style.opacity = '0.6';
            }
            
            tagEl.addEventListener('click', (e) => {
                e.stopPropagation();
                this.searchForTag(tagName, tagValue);
            });
            
            tagEl.addEventListener('mouseenter', () => {
                tagEl.style.background = 'var(--tag-background-hover)';
            });
            
            tagEl.addEventListener('mouseleave', () => {
                tagEl.style.background = 'var(--tag-background)';
            });

            lastIndex = match.index + match[0].length;
        }

        // Add remaining text after last tag
        if (lastIndex < text.length) {
            const remainingText = text.substring(lastIndex);
            container.createSpan({ text: remainingText });
        }
    }

    private renderTags(tags: Record<string, string>, container: HTMLElement) {
        Object.entries(tags).forEach(([key, value]) => {
            const tagEl = container.createSpan({ cls: 'taskpaper-tag' });
            tagEl.style.display = 'inline-block';
            tagEl.style.background = 'var(--tag-background)';
            tagEl.style.color = 'var(--tag-color)';
            tagEl.style.padding = '0.1em 0.3em';
            tagEl.style.borderRadius = '0.25em';
            tagEl.style.fontSize = '0.85em';
            tagEl.style.marginLeft = '0.25em';
            tagEl.style.marginRight = '0.25em';
            tagEl.style.fontWeight = '500';
            tagEl.style.cursor = 'pointer';
            tagEl.style.userSelect = 'none';
            
            if (['start', 'due', 'done'].includes(key)) {
                const icon = key === 'start' ? '📅' : key === 'due' ? '⏰' : '✅';
                tagEl.setText(`${icon} ${value || key}`);
            } else {
                tagEl.setText(`#${key}${value ? `/${value}` : ''}`);
            }
            
            // Make tags clickable - trigger search for the tag
            tagEl.addEventListener('click', () => {
                this.searchForTag(key, value);
            });
            
            tagEl.addEventListener('mouseenter', () => {
                tagEl.style.background = 'var(--tag-background-hover)';
            });
            
            tagEl.addEventListener('mouseleave', () => {
                tagEl.style.background = 'var(--tag-background)';
            });
        });
    }

    private searchForTag(tagName: string, tagValue?: string) {
        const searchTerm = tagValue ? `@${tagName}(${tagValue})` : `@${tagName}`;
        
        // Use Obsidian's global search
        (this.app as any).internalPlugins.getPluginById('global-search')?.instance?.openGlobalSearch(searchTerm);
        
        new Notice(`Searching for: ${searchTerm}`);
    }

    private isInArchivedSection(item: TaskPaperItem): boolean {
        // Check if this item is in an archived section
        return item.section?.includes('archive') || false;
    }

    private async toggleTaskDoneInFile(item: TaskPaperItem, done: boolean, sourcePath: string) {
        try {
            const file = this.app.vault.getAbstractFileByPath(sourcePath);
            if (!(file instanceof TFile)) return;

            const content = await this.app.vault.read(file);
            const lines = content.split('\n');
            
            if (item.line >= lines.length) return;
            
            let line = lines[item.line];
            const now = new Date();
            const timestamp = now.toISOString().slice(0, 19).replace('T', ' ');
            
            // Extract task ID if present (should be at the end)
            const taskIdMatch = line.match(/<([^>]+)>$/);
            let taskId = '';
            if (taskIdMatch) {
                taskId = ` ${taskIdMatch[0]}`;
                line = line.replace(/<[^>]+>$/, '').trim();
            }
            
            if (done) {
                // Add @done tag with timestamp
                if (!line.includes('@done')) {
                    line = `${line} @done(${timestamp})${taskId}`;
                }
            } else {
                // Remove @done tag
                line = line.replace(/@done(?:\([^)]*\))?/g, '').trim();
                line = `${line}${taskId}`;
            }
            
            lines[item.line] = line;
            const newContent = lines.join('\n');
            await this.app.vault.modify(file, newContent);
            
            // Small delay to allow file system to settle before next interaction
            await new Promise(resolve => setTimeout(resolve, 50));
            
            new Notice(`Task ${done ? 'completed' : 'reopened'}`);
        } catch (error) {
            console.error('Error updating task status:', error);
            new Notice('Failed to update task status');
        }
    }

    private async setReadingView(file: TFile) {
        const leaves = this.app.workspace.getLeavesOfType('markdown');
        for (const leaf of leaves) {
            if (leaf.view instanceof MarkdownView && leaf.view.file === file) {
                const state = leaf.view.getState();
                state.mode = 'preview';
                await leaf.view.setState(state, { history: false });
                break;
            }
        }
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}


class TaskPaperSettingTab extends PluginSettingTab {
    plugin: TaskPaperPlugin;

    constructor(app: App, plugin: TaskPaperPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();

        containerEl.createEl('h2', { text: 'Doing File Settings' });

        new Setting(containerEl)
            .setName('Doing file path')
            .setDesc('Path to the Doing.md file (relative to vault root)')
            .addText(text => text
                .setPlaceholder('Doing.md')
                .setValue(this.plugin.settings.doingFilePath)
                .onChange(async (value) => {
                    this.plugin.settings.doingFilePath = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Auto-create Doing file')
            .setDesc('Automatically create Doing.md file if it doesn\'t exist')
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.autoCreateDoingFile)
                .onChange(async (value) => {
                    this.plugin.settings.autoCreateDoingFile = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Auto-open in reading view')
            .setDesc('Automatically switch to reading view when opening Doing.md')
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.autoOpenInReadingView)
                .onChange(async (value) => {
                    this.plugin.settings.autoOpenInReadingView = value;
                    await this.plugin.saveSettings();
                }));
    }
}