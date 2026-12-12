import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnInit } from '@angular/core';
import { MenuItem, PrimeIcons } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenubarModule } from 'primeng/menubar';

import { COLORS } from '../../../../constants';
import { WINDOW } from '../../../app';

type Page = 'home' | 'about' | 'portfolio' | 'gallery' | 'contact';

@Component({
	selector: 'app-nav',
	imports: [ButtonModule, CommonModule, MenubarModule],
	standalone: true,
	templateUrl: './nav.html',
	styleUrl: './nav.scss',
})
export class NavComponent implements OnInit {
	@Input() current: Page = 'home';
	public navItems: MenuItem[] = [];
	public readonly navBar = {
		colorScheme: {
			light: {
				root: {
					background: COLORS.CONTRAST,
					borderColor: COLORS.CONTRAST,
					borderRadius: 0,
				},
				item: {
					color: COLORS.PRIMARY,
				},
				submenu: {
					background: COLORS.CONTRAST,
					borderColor: COLORS.CONTRAST,
				},
			},
		},
	};
	private window = inject(WINDOW);

	ngOnInit(): void {
		this.navItems = [
			{
				label: 'Home',
				icon: PrimeIcons.HOME,
				routerLink: '/',
				style: this.itemStyle('home'),
			},
			{
				label: 'About',
				icon: PrimeIcons.USER,
				routerLink: '/about',
				style: this.itemStyle('about'),
			},
			{
				label: 'Portfolio',
				icon: PrimeIcons.BRIEFCASE,
				routerLink: '/portfolio',
				style: this.itemStyle('portfolio'),
			},
			{
				label: 'Gallery',
				icon: PrimeIcons.IMAGES,
				routerLink: '/gallery',
				style: this.itemStyle('gallery'),
			},
			{
				label: 'Contact',
				icon: PrimeIcons.ENVELOPE,
				routerLink: '/contact',
				style: this.itemStyle('contact'),
			},
		];
	}

	public itemStyle(pageName: string): Record<string, string> {
		if (this.current === pageName) {
			if (this.window.innerWidth <= 1280) {
				return {
					'border-left': `2px solid ${COLORS.ACCENT}`,
				};
			} else {
				return {
					'border-bottom': `2px solid ${COLORS.ACCENT}`,
				};
			}
		} else return {};
	}
}
