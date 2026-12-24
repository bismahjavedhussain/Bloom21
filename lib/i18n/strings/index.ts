/** Every UI string namespace. scripts/test-i18n.ts walks this object to check all three languages exist. */
import { common } from "./common";
import { onboarding } from "./onboarding";
import { emergency } from "./emergency";
import { settings } from "./settings";
import { sage } from "./sage";
import { community } from "./community";
import { child } from "./child";
import { breathing } from "./breathing";
import { doctors } from "./doctors";
import { admin } from "./admin";
import { reports } from "./reports";
import { helper } from "./helper";
import { legal } from "./legal";
import { install } from "./install";
import { membership } from "./membership";
import { account } from "./account";
import { heart } from "./heart";

export const S = { common, onboarding, emergency, settings, sage, community, child, breathing, doctors, admin, reports, helper, legal, install, membership, account, heart };
export type Strings = typeof S;
