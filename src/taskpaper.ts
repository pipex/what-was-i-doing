import {
  App,
  MarkdownRenderChild,
  MarkdownRenderer,
  Notice,
  TFile,
} from 'obsidian';

interface Tag {
  name: string;
  meta?: string;
}

interface Task {
  id: string;
  createdAt: Date;
  description: string;
  note?: string;

  // Obtained from the @done(<date>)
  finishedAt?: Date;

  // List orDocumentf special tags with metadata in them, e.g. @from(...). Exclude @done
  tags: Tag[];
}

interface Document {
  tasks: Task[];
  // render the document as markdown
  render(): string;
}

class TaskParseError extends Error { }

const TASK_REGEX = /^- (\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})\s*\|\s*(.*)$/;
const TASK_ID_REGEX = /<([^>]+)>\s*$/;
const TASK_TAGS_REGEX = /@(\w+)(\([^)]*\))?/g;
const TASK_DATE_REGEX = /\((\d{4}-\d{2}-\d{2})\s*(\d{2}:\d{2})?\)/;

function isProject(line: string): boolean {
  return /^[^-].*:/.test(line);
}

function isTask(line: string): boolean {
  return TASK_REGEX.test(line);
}

function getIndentLevel(line: string): number {
  let level = 0;
  for (const char of line) {
    if (char === '\t') {
      level++;
    } else {
      break;
    }
  }
  return Math.floor(level);
}

function parseProjectName(line: string): string {
  const projectName = line.slice(0, -1).trim();
  return projectName.toLowerCase();
}

function parseTask(content: string): Task {
  const tags: Tag[] = [];
  let finishedAt: Date | undefined;
  let id = '';

  // Extract creation date from description (assumes format: YYYY-MM-DD HH:MM | description)
  const dateMatch = content.match(TASK_REGEX);
  let createdAt = new Date();

  if (dateMatch) {
    createdAt = new Date(`${dateMatch[1]}T${dateMatch[2]}:00`);
    content = dateMatch[3];
  } else {
    throw new TaskParseError(
      `failed to get date from task content: ${content}`,
    );
  }

  // Extract ID from angle brackets at the end
  const idMatch = content.match(TASK_ID_REGEX);
  if (idMatch) {
    id = idMatch[1];
    content = content.replace(TASK_ID_REGEX, '').trim();
  } else {
    throw new TaskParseError(`failed to get id from task content: ${content}`);
  }

  // Extract tags and process @done
  const description = content
    .replace(TASK_TAGS_REGEX, (_, tagName, meta) => {
      // if the tagname is 'done', then update finishedAt
      if (tagName === 'done' && meta) {
        const dateMatch = meta.match(TASK_DATE_REGEX);
        if (dateMatch) {
          if (dateMatch[2]) {
            finishedAt = new Date(`${dateMatch[1]}T${dateMatch[2]}:00`);
          } else {
            finishedAt = new Date(dateMatch[1]);
          }
        }
        return '';
        // if the tag has metadata, this is a special tag, so remove it
        // and add it to the tags list
      } else if (meta) {
        meta = meta.slice(1, -1);
        tags.push({ name: tagName, meta });
        return '';
      } else {
        // replace the tag with the obsidian format
        return `#${tagName}`;
      }
    })
    .trim();

  return { id, createdAt, description, tags, finishedAt };
}

function renderAsMarkdown(taskPaper: Document): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const lastWeekStart = new Date(today);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);

  const sections = {
    today: [] as Task[],
    yesterday: [] as Task[],
    lastWeek: [] as Task[],
    before: [] as Task[],
  };

  // Group tasks by date
  for (const task of taskPaper.tasks) {
    const taskDate = new Date(
      task.createdAt.getFullYear(),
      task.createdAt.getMonth(),
      task.createdAt.getDate(),
    );

    if (taskDate.getTime() === today.getTime()) {
      sections.today.push(task);
    } else if (taskDate.getTime() === yesterday.getTime()) {
      sections.yesterday.push(task);
    } else if (taskDate >= lastWeekStart) {
      sections.lastWeek.push(task);
    } else {
      sections.before.push(task);
    }
  }

  function renderSection(title: string, tasks: Task[]): string {
    if (tasks.length === 0) return '';

    let section = `## ${title}\n\n`;
    for (const task of tasks) {
      const checkbox = task.finishedAt ? '- [x]' : '- [ ]';
      section += `${checkbox} ${task.description}\n`;
      if (task.note) {
        const noteText = task.note
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
        section += noteText + '\n';
      }
      section += '\n';
    }
    return section;
  }

  const markdown = [
    renderSection('Today', sections.today),
    renderSection('Yesterday', sections.yesterday),
    renderSection('Last Week', sections.lastWeek),
    renderSection('Before', sections.before),
  ]
    .filter((section) => section)
    .join('');

  return markdown.trim();
}

function parseDocument(
  input: string,
  includeArchived: boolean = false,
): Document {
  const lines = input.split('\n');
  const tasks: Task[] = [];
  let currentTask: Task | null = null;
  let inArchivedSection = false;
  let baseNoteIndent: number | null = null;

  for (const line of lines) {
    const indentLevel = getIndentLevel(line);
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      continue;
    }

    if (isProject(trimmed)) {
      const projectName = parseProjectName(trimmed);
      if (projectName === 'archive') {
        inArchivedSection = true;
        if (!includeArchived) {
          break;
        }
      }
      continue;
    }

    if (isTask(trimmed)) {
      currentTask = parseTask(trimmed);
      tasks.push(currentTask);
      baseNoteIndent = null; // Reset for new task
    } else if (indentLevel > 0 && currentTask) {
      // This is a note line for the current task
      if (baseNoteIndent === null) {
        baseNoteIndent = indentLevel;
      }

      // Remove only the base indentation, preserving relative indentation
      const baseIndentStr = '\t'.repeat(baseNoteIndent);
      const noteContent = line.startsWith(baseIndentStr)
        ? line.slice(baseNoteIndent).trimEnd()
        : line.trim();

      if (currentTask.note) {
        currentTask.note += '\n' + noteContent;
      } else {
        currentTask.note = noteContent;
      }
    }
  }

  const self = {
    tasks,
    render() {
      return renderAsMarkdown(self);
    },
  };

  return self;
}

/**
 * Obsidian taskpaper component
 */
export class TaskPaper extends MarkdownRenderChild {
  private app: App;
  private content: string;
  private sourcePath: string;
  private includeArchived: boolean;
  private document: Document;

  constructor(
    app: App,
    containerEl: HTMLElement,
    content: string,
    sourcePath: string,
    includeArchived = false,
  ) {
    super(containerEl);
    this.app = app;
    this.content = content;
    this.sourcePath = sourcePath;
    this.includeArchived = includeArchived;
  }

  onload() {
    try {
      this.document = parseDocument(this.content, this.includeArchived);

      MarkdownRenderer.render(
        this.app,
        this.document.render(),
        this.containerEl,
        this.sourcePath,
        this,
      ).then(() => {
        // Add decorations after markdown is rendered
        this.addTaskDecorations();
      });
    } catch (error) {
      console.error('Error rendering TaskPaper content:', error);
    }
  }

  private addTaskDecorations() {
    const checkboxes = this.containerEl.querySelectorAll(
      'input[type="checkbox"]',
    );
    const tasks = this.document.tasks;

    // Add class to blockquotes to prevent strikethrough
    const blockquotes = this.containerEl.querySelectorAll('li blockquote');
    blockquotes.forEach((blockquote) => {
      blockquote.classList.add('task-note');
    });

    checkboxes.forEach((checkbox: HTMLInputElement, index) => {
      if (index < tasks.length) {
        const task = tasks[index];

        // Add task ID as data attribute
        checkbox.setAttribute('data-task-id', task.id);

        const checkboxContainer = checkbox.parentNode;
        if (checkboxContainer) {
          // Add date decoration at the beginning
          const dateSpan = document.createElement('span');
          dateSpan.className = 'task-date';
          dateSpan.textContent = this.formatTaskTime(task.createdAt);

          // Insert after checkbox
          const textNode = checkbox.nextSibling;
          if (textNode) {
            checkboxContainer.insertBefore(dateSpan, textNode);

            // Add duration decoration right after task text if task is completed
            if (task.finishedAt) {
              const durationSpan = document.createElement('span');
              durationSpan.className = 'task-duration';
              durationSpan.textContent = ` (${this.calculateDuration(task.createdAt, task.finishedAt)})`;
              checkboxContainer.insertBefore(durationSpan, textNode);
            }
            checkboxContainer.insertBefore(
              document.createTextNode(' | '),
              textNode,
            );
          }
        }
      }
    });
  }

  private formatTaskTime(date: Date): string {
    return (
      date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }) +
      ' ' +
      date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    );
  }

  private calculateDuration(createdAt: Date, finishedAt: Date): string {
    const durationMs = finishedAt.getTime() - createdAt.getTime();
    const hours = Math.floor(durationMs / (1000 * 60 * 60));
    const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  }
}
