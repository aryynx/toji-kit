// #file google
import type { ObjectId } from "mongodb";

// The _id is "provider:subject", so one Google account belongs to one user.
export type OAuthAccountDoc = { _id: string; userId: ObjectId };
