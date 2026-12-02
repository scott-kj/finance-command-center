import { createAccountDeleteHandler } from '../_shared/handlers.ts';
import { runtimeDependencies } from '../_shared/runtime.ts';
declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };
Deno.serve(createAccountDeleteHandler(runtimeDependencies()));
