/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as athletes from "../athletes.js";
import type * as auth from "../auth.js";
import type * as board from "../board.js";
import type * as currentUser from "../currentUser.js";
import type * as exampleExercises from "../exampleExercises.js";
import type * as exampleTrainings from "../exampleTrainings.js";
import type * as exercises from "../exercises.js";
import type * as groups from "../groups.js";
import type * as images from "../images.js";
import type * as lib_catalog from "../lib/catalog.js";
import type * as lib_groupToken from "../lib/groupToken.js";
import type * as lib_guard from "../lib/guard.js";
import type * as lib_muscles from "../lib/muscles.js";
import type * as lib_secret from "../lib/secret.js";
import type * as lib_skills from "../lib/skills.js";
import type * as lib_text from "../lib/text.js";
import type * as lib_trainingCatalog from "../lib/trainingCatalog.js";
import type * as lib_weekdays from "../lib/weekdays.js";
import type * as results from "../results.js";
import type * as seed from "../seed.js";
import type * as sessions from "../sessions.js";
import type * as trainings from "../trainings.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  athletes: typeof athletes;
  auth: typeof auth;
  board: typeof board;
  currentUser: typeof currentUser;
  exampleExercises: typeof exampleExercises;
  exampleTrainings: typeof exampleTrainings;
  exercises: typeof exercises;
  groups: typeof groups;
  images: typeof images;
  "lib/catalog": typeof lib_catalog;
  "lib/groupToken": typeof lib_groupToken;
  "lib/guard": typeof lib_guard;
  "lib/muscles": typeof lib_muscles;
  "lib/secret": typeof lib_secret;
  "lib/skills": typeof lib_skills;
  "lib/text": typeof lib_text;
  "lib/trainingCatalog": typeof lib_trainingCatalog;
  "lib/weekdays": typeof lib_weekdays;
  results: typeof results;
  seed: typeof seed;
  sessions: typeof sessions;
  trainings: typeof trainings;
  users: typeof users;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
