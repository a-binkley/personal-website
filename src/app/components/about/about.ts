import { Clipboard } from '@angular/cdk/clipboard';
import { Component } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { Toast } from 'primeng/toast';

import { about, COLORS } from '../../../constants';
import { NavComponent } from '../shared/nav/nav';

@Component({
	selector: 'app-about',
	imports: [NavComponent, ButtonModule, Toast],
	providers: [MessageService],
	standalone: true,
	templateUrl: './about.html',
	styleUrl: './about.scss',
})
export class AboutComponent {
	public readonly text = about;
	public readonly emailAddress = 'adrianbinkley@gmail.com';
	constructor(
		private clipboard: Clipboard,
		private msgSvc: MessageService,
	) {}

	public copyEmail() {
		this.clipboard.copy(this.emailAddress);
		this.msgSvc.add({
			severity: 'info',
			summary: 'Copied',
			detail: 'Email address copied to clipboard',
			life: 3000,
		});
	}

	public readonly emailCopyBtn = {
		colorScheme: {
			light: {
				root: {
					primary: {
						color: COLORS.ACCENT,
						background: COLORS.PRIMARY,
						borderColor: COLORS.ACCENT,
					},
				},
			},
		},
	};
}
