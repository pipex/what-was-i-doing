import { TaskPaperDocument, TaskPaperItem, TaskPaperParser } from './taskpaper-parser';

export class MarkdownConverter {
    static taskPaperToMarkdown(content: string): string {
        const doc = TaskPaperParser.parse(content);
        return this.convertDocumentToMarkdown(doc);
    }

    private static convertDocumentToMarkdown(doc: TaskPaperDocument): string {
        const lines: string[] = [];
        
        for (const item of doc.items) {
            const line = this.convertItemToMarkdown(item);
            lines.push(line);
        }

        const tags = Array.from(doc.allTags).map(tag => `#${tag}`).join(' ');
        if (tags) {
            lines.push('');
            lines.push(`Tags: ${tags}`);
        }

        return lines.join('\n');
    }

    private static convertItemToMarkdown(item: TaskPaperItem): string {
        const indent = '  '.repeat(item.indent);
        let prefix = '';
        let text = item.text;

        switch (item.type) {
            case 'project':
                prefix = '# ';
                break;
            case 'task':
                prefix = item.done ? '- [x] ' : '- [ ] ';
                break;
            case 'note':
                prefix = '';
                break;
        }

        const tagStrings = this.formatTags(item.tags);
        if (tagStrings.length > 0) {
            text += ' ' + tagStrings.join(' ');
        }

        const dates = TaskPaperParser.extractDates(item.tags);
        const dateInfo = this.formatDates(dates);
        if (dateInfo) {
            text += ` ${dateInfo}`;
        }

        return `${indent}${prefix}${text}`;
    }

    private static formatTags(tags: Record<string, string>): string[] {
        return Object.entries(tags)
            .filter(([key]) => !['start', 'due', 'done'].includes(key))
            .map(([key, value]) => value ? `#${key}/${value}` : `#${key}`);
    }

    private static formatDates(dates: { start?: Date; due?: Date; done?: Date }): string {
        const parts: string[] = [];
        
        if (dates.start) {
            parts.push(`📅 ${this.formatDate(dates.start)}`);
        }
        if (dates.due) {
            parts.push(`⏰ ${this.formatDate(dates.due)}`);
        }
        if (dates.done) {
            parts.push(`✅ ${this.formatDate(dates.done)}`);
        }

        return parts.length > 0 ? `(${parts.join(', ')})` : '';
    }

    private static formatDate(date: Date): string {
        return date.toISOString().split('T')[0];
    }

    static markdownToTaskPaper(content: string): string {
        const lines = content.split('\n');
        const taskPaperLines: string[] = [];

        for (const line of lines) {
            const converted = this.convertMarkdownLineToTaskPaper(line);
            if (converted !== null) {
                taskPaperLines.push(converted);
            }
        }

        return taskPaperLines.join('\n');
    }

    private static convertMarkdownLineToTaskPaper(line: string): string | null {
        const trimmed = line.trim();
        
        if (trimmed === '' || trimmed.startsWith('Tags:')) {
            return null;
        }

        const indentMatch = line.match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1] : '';

        if (trimmed.startsWith('# ')) {
            const text = trimmed.slice(2);
            return `${indent}${this.extractTextAndTags(text)}:`;
        }

        if (trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
            const text = trimmed.slice(6);
            const { cleanText, tags } = this.parseTextAndTags(text);
            tags.push('@done');
            return `${indent}- ${cleanText}${tags.length > 0 ? ' ' + tags.join(' ') : ''}`;
        }

        if (trimmed.startsWith('- [ ] ')) {
            const text = trimmed.slice(6);
            return `${indent}- ${this.extractTextAndTags(text)}`;
        }

        if (trimmed.startsWith('- ')) {
            const text = trimmed.slice(2);
            return `${indent}- ${this.extractTextAndTags(text)}`;
        }

        return `${indent}${this.extractTextAndTags(trimmed)}`;
    }

    private static extractTextAndTags(text: string): string {
        const { cleanText, tags } = this.parseTextAndTags(text);
        return cleanText + (tags.length > 0 ? ' ' + tags.join(' ') : '');
    }

    private static parseTextAndTags(text: string): { cleanText: string; tags: string[] } {
        const tags: string[] = [];
        let cleanText = text;

        const dateMatch = text.match(/\(([^)]*)\)$/);
        if (dateMatch) {
            const dateInfo = dateMatch[1];
            cleanText = text.replace(/\s*\([^)]*\)$/, '');
            
            const startMatch = dateInfo.match(/📅\s*(\d{4}-\d{2}-\d{2})/);
            if (startMatch) {
                tags.push(`@start(${startMatch[1]})`);
            }
            
            const dueMatch = dateInfo.match(/⏰\s*(\d{4}-\d{2}-\d{2})/);
            if (dueMatch) {
                tags.push(`@due(${dueMatch[1]})`);
            }
            
            const doneMatch = dateInfo.match(/✅\s*(\d{4}-\d{2}-\d{2})/);
            if (doneMatch) {
                tags.push(`@done(${doneMatch[1]})`);
            }
        }

        const hashTagRegex = /#(\w+)(?:\/([^#\s]+))?/g;
        let match;
        while ((match = hashTagRegex.exec(cleanText)) !== null) {
            const tagName = match[1];
            const tagValue = match[2];
            tags.push(tagValue ? `@${tagName}(${tagValue})` : `@${tagName}`);
        }
        
        cleanText = cleanText.replace(/#\w+(?:\/[^#\s]+)?/g, '').trim();

        return { cleanText, tags };
    }
}