import {
	BootstrapContext,
	bootstrapApplication,
} from '@angular/platform-browser';
import { AppComponent } from './app/app';
import { config } from './app/app.config.server';

// Angular 19.2.x requires the server bootstrap to receive the platform context.
const bootstrap = (context: BootstrapContext) =>
	bootstrapApplication(AppComponent, config, context);

export default bootstrap;
