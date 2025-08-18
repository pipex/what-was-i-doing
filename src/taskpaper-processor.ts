export interface TaskPaperProcessor {
	process(input: string): string;
}

export class TaskPaperToMarkdownProcessor implements TaskPaperProcessor {
	process(input: string): string {
		const lines = input.split('\n');
		const result: string[] = [];

		for (const line of lines) {
			if (line.trim() === '') {
				result.push('');
				continue;
			}

			const processedLine = this.processLine(line);
			result.push(processedLine);
		}

		return result.join('\n');
	}

	private processLine(line: string): string {
		const trimmed = line.trim();
		const indentLevel = this.getIndentLevel(line);

		if (this.isProject(trimmed)) {
			return this.convertProject(trimmed);
		}

		if (this.isTask(trimmed)) {
			if (indentLevel > 0 && indentLevel <= 1) {
				return this.convertTask(trimmed);
			} else if (indentLevel > 1) {
				return this.convertNote(line);
			}
		}

		if (indentLevel > 0 && !this.isTask(trimmed)) {
			return this.convertNote(line);
		}

		return line;
	}

	private getIndentLevel(line: string): number {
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

	private isProject(line: string): boolean {
		return line.endsWith(':');
	}

	private isTask(line: string): boolean {
		return line.startsWith('- ');
	}

	private convertProject(line: string): string {
		const projectName = line.slice(0, -1).trim();
		return `## ${projectName}`;
	}

	private convertTask(line: string): string {
		const taskContent = line.slice(2);
		const isDone = this.isDoneTask(taskContent);
		const processedContent = this.processTags(taskContent);

		const checkbox = isDone ? '- [x]' : '- [ ]';
		return `${checkbox} ${processedContent}`;
	}

	private convertNote(line: string): string {
		// Remove the first tab
		const trimmed = line.trim();
		const processedContent = this.processTags(trimmed);
		return `> ${processedContent}`;
	}

	private isDoneTask(content: string): boolean {
		return /@done\(\d{4}-\d{2}-\d{2}\)/.test(content);
	}

	private processTags(content: string): string {
		return content.replace(/@(\w+)(\([^)]*\))?/g, (_, tagName, params) => {
			if (tagName === 'done' && params) {
				return `#done`;
			}
			return `#${tagName}`;
		});
	}
}
