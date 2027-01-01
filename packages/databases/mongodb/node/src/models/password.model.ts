// #file email-password
import type { ObjectId } from "mongodb";

// The _id is the user's id, so one user has one password.
export type PasswordDoc = { _id: ObjectId; passwordHash: string };
