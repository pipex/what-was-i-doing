export interface TaskPaperItem {
    type: 'project' | 'task' | 'note';
    text: string;
    tags: Record<string, string>;
    indent: number;
    indentLevel: number;
    done: boolean;
    line: number;
    section?: string; // Track which section this item belongs to
}

export interface TaskPaperDocument {
    items: TaskPaperItem[];
    allTags: Set<string>;
}

export class TaskPaperParser {
    static parse(content: string): TaskPaperDocument {
        const lines = content.split('\n');
        const items: TaskPaperItem[] = [];
        const allTags = new Set<string>();
        let currentSection = '';

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.trim() === '') continue;

            const item = this.parseLine(line, i);
            if (item) {
                // Track section for archive detection
                if (item.type === 'project') {
                    currentSection = item.text.toLowerCase();
                }
                item.section = currentSection;
                
                items.push(item);
                Object.keys(item.tags).forEach(tag => allTags.add(tag));
            }
        }

        return { items, allTags };
    }

    private static parseLine(line: string, lineNumber: number): TaskPaperItem | null {
        // Calculate indentation level considering tabs
        const leadingWhitespace = line.match(/^(\s*)/)?.[1] || '';
        const tabCount = (leadingWhitespace.match(/\t/g) || []).length;
        const spaceCount = (leadingWhitespace.match(/ /g) || []).length;
        
        // Convert spaces to tab equivalents (4 spaces = 1 tab level)
        const indentLevel = tabCount + Math.floor(spaceCount / 4);
        const indent = line.length - line.trimStart().length; // Keep original for display
        
        const trimmed = line.trim();
        
        if (trimmed === '') return null;

        const tags = this.extractTags(trimmed);
        let text = this.removeTagsFromText(trimmed);
        
        // Remove doing IDs (text between < >)
        text = text.replace(/<[^>]+>/g, '').trim();
        
        let type: 'project' | 'task' | 'note';
        let done = false;

        if (text.endsWith(':')) {
            type = 'project';
            text = text.slice(0, -1);
        } else if (text.startsWith('- ') && indentLevel <= 1) {
            // Items with 0 or 1 tab indentation starting with "- " are tasks
            type = 'task';
            text = text.slice(2);
            done = tags.hasOwnProperty('done');
        } else {
            type = 'note';
            // Keep leading "- " for notes to render as lists
            // Don't remove the "- " for notes - they should show as bullet lists
        }

        return {
            type,
            text,
            tags,
            indent,
            indentLevel,
            done,
            line: lineNumber
        };
    }

    private static extractTags(text: string): Record<string, string> {
        const tags: Record<string, string> = {};
        const tagRegex = /@(\w+)(?:\(([^)]*)\))?/g;
        let match;

        while ((match = tagRegex.exec(text)) !== null) {
            const tagName = match[1];
            const tagValue = match[2] || '';
            // Only extract @done and tags after @done as special tags
            if (tagName === 'done' || this.isTagAfterDone(text, match.index)) {
                tags[tagName] = tagValue;
            }
        }

        return tags;
    }

    private static isTagAfterDone(text: string, tagIndex: number): boolean {
        const doneMatch = text.match(/@done(?:\([^)]*\))?/);
        if (!doneMatch || doneMatch.index === undefined) return false;
        return tagIndex > doneMatch.index;
    }

    private static removeTagsFromText(text: string): string {
        // Only remove @done and any tags that come after @done
        let result = text;
        const doneMatch = text.match(/@done(?:\([^)]*\))?/);
        
        if (doneMatch && doneMatch.index !== undefined) {
            // Keep everything before @done, remove @done and everything after
            result = text.substring(0, doneMatch.index).trim();
        }
        
        return result;
    }

    static extractDates(tags: Record<string, string>): { start?: Date; due?: Date; done?: Date } {
        const dates: { start?: Date; due?: Date; done?: Date } = {};

        if (tags.start) {
            dates.start = this.parseDate(tags.start);
        }
        if (tags.due) {
            dates.due = this.parseDate(tags.due);
        }
        if (tags.done && tags.done !== '') {
            dates.done = this.parseDate(tags.done);
        }

        return dates;
    }

    private static parseDate(dateString: string): Date | undefined {
        if (!dateString) return undefined;
        
        const date = new Date(dateString);
        return isNaN(date.getTime()) ? undefined : date;
    }
}