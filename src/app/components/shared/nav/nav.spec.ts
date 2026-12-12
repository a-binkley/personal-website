import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { NavComponent } from './nav';

describe('NavComponent', () => {
	let component: NavComponent;
	let fixture: ComponentFixture<NavComponent>;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [NavComponent, RouterTestingModule],
		}).compileComponents();

		fixture = TestBed.createComponent(NavComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('links to the gallery', () => {
		const item = component.navItems.find((i) => i.label === 'Gallery');
		expect(item?.routerLink).toBe('/gallery');
	});
});
