/** Names shared by the gate Worker and its config generator. */

/** The env binding the gate uses to reach an app: SVC_RECIPES, SVC_BOARD_GAMES, … */
export function appBinding(slug: string): string {
  return `SVC_${slug.toUpperCase().replace(/-/g, '_')}`;
}

/** The Worker name an app deploys as. */
export function appWorkerName(slug: string): string {
  return `webecke-app-${slug}`;
}

/** An app's origin from the template, e.g. https://{slug}.webecke.dev → https://recipes.webecke.dev */
export function appOrigin(template: string, slug: string): string {
  return new URL(template.replace('{slug}', slug)).origin;
}
