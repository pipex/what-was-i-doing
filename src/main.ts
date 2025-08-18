import {
	App,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TFile,
	MarkdownRenderer,
	MarkdownView,
	MarkdownRenderChild,
} from 'obsidian';
import * as path from 'path';
import { TaskPaperToMarkdownProcessor } from './taskpaper-processor';

interface WwidSettings {
	doingFilePath: string;
	autoCreateDoingFile: boolean;
}

const DEFAULT_SETTINGS: WwidSettings = {
	doingFilePath: 'What was I doing.md',
	autoCreateDoingFile: true,
};

class TaskPaperRenderChild extends MarkdownRenderChild {
	private app: App;
	private content: string;
	private sourcePath: string;
	private taskpaperProcessor = new TaskPaperToMarkdownProcessor();

	constructor(
		containerEl: HTMLElement,
		app: App,
		content: string,
		sourcePath: string,
	) {
		super(containerEl);
		this.app = app;
		this.content = content;
		this.sourcePath = sourcePath;
	}

	onload() {
		try {
			const markdown = this.taskpaperProcessor.process(this.content);

			if (markdown.length > 0) {
				MarkdownRenderer.render(
					this.app,
					markdown,
					this.containerEl,
					this.sourcePath,
					this,
				);
			}
		} catch (error) {
			console.error('Error rendering TaskPaper content:', error);
		}
	}
}

export default class WwidPlugin extends Plugin {
	settings: WwidSettings;

	private isDoingFile(filePath: string): boolean {
		if (!filePath) return false;
		const normalizedPath = path.normalize(filePath);
		const normalizedDoingPath = path.normalize(this.settings.doingFilePath);

		return normalizedPath === normalizedDoingPath;
	}

	private async ensureDoingFileExists() {
		const file = this.app.vault.getAbstractFileByPath(
			this.settings.doingFilePath,
		);
		if (!file) {
			await this.app.vault.create(this.settings.doingFilePath, '');
			new Notice(`Created '${this.settings.doingFilePath}'`);
		}
	}

	private async openDoingFile() {
		let file = this.app.vault.getAbstractFileByPath(
			this.settings.doingFilePath,
		);

		if (!file) {
			await this.ensureDoingFileExists();
			file = this.app.vault.getAbstractFileByPath(this.settings.doingFilePath);
		}

		if (file instanceof TFile) {
			const leaf = this.app.workspace.getLeaf(false);
			await leaf.openFile(file);
		}
	}

	async onload() {
		await this.loadSettings();

		// Add ribbon icon to sidebar
		this.addRibbonIcon('checkmark', 'What was I doing', () => {
			this.openDoingFile();
		});

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new WwidSettingTab(this.app, this));

		this.registerMarkdownPostProcessor(async (el, ctx) => {
			if (
				this.isDoingFile(ctx.sourcePath) &&
				!el.hasClass('what-was-i-doing')
			) {
				try {
					// Get the raw file content
					const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
					if (!(file instanceof TFile)) return;

					const rawContent = await this.app.vault.read(file);

					// Create a container for custom rendering
					const container = document.createElement('div');
					container.addClass('what-was-i-doing');

					// Clear the element. We will replace with our rendered content
					el.empty();
					el.appendChild(container);

					ctx.addChild(
						new TaskPaperRenderChild(
							container,
							this.app,
							rawContent,
							ctx.sourcePath,
						),
					);
				} catch (error) {
					console.error('Error processing TaskPaper content:', error);
				}
			}
		});

		if (this.settings.autoCreateDoingFile) {
			this.ensureDoingFileExists();
		}

		this.app.workspace.on('file-open', (file) => {
			if (file && this.isDoingFile(file.path)) {
				this.setReadingView(file);
			}
		});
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

	onunload() { }

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

class WwidSettingTab extends PluginSettingTab {
	plugin: WwidPlugin;

	constructor(app: App, plugin: WwidPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'What was I doing Settings' });

		new Setting(containerEl)
			.setName('File path')
			.setDesc("Path to the 'doing' file (relative to vault root)")
			.addText((text) =>
				text
					.setPlaceholder('What was I doing.md')
					.setValue(this.plugin.settings.doingFilePath)
					.onChange(async (value) => {
						this.plugin.settings.doingFilePath = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Auto-create file')
			.setDesc("Automatically create an empty 'doing' file if it doesn't exist")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoCreateDoingFile)
					.onChange(async (value) => {
						this.plugin.settings.autoCreateDoingFile = value;
						await this.plugin.saveSettings();
					}),
			);
	}
}
