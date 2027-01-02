import { Router } from "express";
import {
  buildSchema, execute, Kind, NoSchemaIntrospectionCustomRule, parse, specifiedRules, validate,
  type DocumentNode, type SelectionSetNode,
} from "graphql";
import { requireAuth } from "../middleware/auth.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { activityRepository } from "../repositories/activity.repository.ts";
import { companyRepository } from "../repositories/company.repository.ts";
import { contactRepository } from "../repositories/contact.repository.ts";
import { dealRepository } from "../repositories/deal.repository.ts";
import { changeActivity, createActivity, deleteActivity, getActivity, listActivities } from "../services/activity.service.ts";
import { changeCompany, createCompany, deleteCompany, getCompany, listCompanies } from "../services/company.service.ts";
import { changeContact, createContact, deleteContact, getContact, listContacts } from "../services/contact.service.ts";
import { changeDeal, createDeal, deleteDeal, getDeal, listDeals } from "../services/deal.service.ts";
import { parseActivity, parseActivityChanges, parseActivityQuery } from "../validators/activity.validator.ts";
import { parseCompany, parseCompanyChanges, parseCompanyQuery } from "../validators/company.validator.ts";
import { parseContact, parseContactChanges, parseContactQuery } from "../validators/contact.validator.ts";
import { parseDeal, parseDealChanges, parseDealQuery } from "../validators/deal.validator.ts";
import { HttpError } from "../utils/http-error.ts";

// Links are scalar IDs, never implicit database reads. Page shapes and cursors match REST.
const schema = buildSchema(`
  enum DealStage { lead qualified proposal won lost }
  enum ActivityKind { call email meeting task }

  type Company { id: ID!, name: String!, website: String, industry: String }
  type Contact { id: ID!, name: String!, email: String, phone: String, company_id: ID }
  type Deal { id: ID!, title: String!, value: Float!, stage: DealStage!, company_id: ID, contact_id: ID }
  type Activity { id: ID!, kind: ActivityKind!, note: String!, done: Boolean!, contact_id: ID, deal_id: ID }

  type CompanyPage { companies: [Company!]!, next: ID }
  type ContactPage { contacts: [Contact!]!, next: ID }
  type DealPage { deals: [Deal!]!, next: ID }
  type ActivityPage { activities: [Activity!]!, next: ID }

  input CreateCompanyInput { name: String!, website: String, industry: String }
  input UpdateCompanyInput { name: String, website: String, industry: String }
  input CreateContactInput { name: String!, email: String, phone: String, company_id: ID }
  input UpdateContactInput { name: String, email: String, phone: String, company_id: ID }
  input CreateDealInput { title: String!, value: Float!, stage: DealStage!, company_id: ID, contact_id: ID }
  input UpdateDealInput { title: String, value: Float, stage: DealStage, company_id: ID, contact_id: ID }
  input CreateActivityInput { kind: ActivityKind!, note: String!, done: Boolean!, contact_id: ID, deal_id: ID }
  input UpdateActivityInput { kind: ActivityKind, note: String, done: Boolean, contact_id: ID, deal_id: ID }

  type Query {
    company(id: ID!): Company
    contact(id: ID!): Contact
    deal(id: ID!): Deal
    activity(id: ID!): Activity
    companies(limit: Int! = 20, after: ID): CompanyPage!
    contacts(limit: Int! = 20, after: ID, company_id: ID): ContactPage!
    deals(limit: Int! = 20, after: ID, stage: DealStage, company_id: ID, contact_id: ID): DealPage!
    activities(limit: Int! = 20, after: ID, kind: ActivityKind, contact_id: ID, deal_id: ID): ActivityPage!
  }
  type Mutation {
    createCompany(input: CreateCompanyInput!): Company!
    updateCompany(id: ID!, input: UpdateCompanyInput!): Company!
    deleteCompany(id: ID!): Boolean!
    createContact(input: CreateContactInput!): Contact!
    updateContact(id: ID!, input: UpdateContactInput!): Contact!
    deleteContact(id: ID!): Boolean!
    createDeal(input: CreateDealInput!): Deal!
    updateDeal(id: ID!, input: UpdateDealInput!): Deal!
    deleteDeal(id: ID!): Boolean!
    createActivity(input: CreateActivityInput!): Activity!
    updateActivity(id: ID!, input: UpdateActivityInput!): Activity!
    deleteActivity(id: ID!): Boolean!
  }
`);

// Count aliases and expand fragment spreads before validation or any database work.
// The visit budget also terminates cycles and limits repeated fragment expansion.
function withinBudget(document: DocumentNode): boolean {
  const operations = document.definitions.filter(def => def.kind === Kind.OPERATION_DEFINITION);
  if (operations.length !== 1) return false;
  const fragments = new Map<string, SelectionSetNode>();
  for (const def of document.definitions) {
    if (def.kind === Kind.FRAGMENT_DEFINITION) fragments.set(def.name.value, def.selectionSet);
    else if (def.kind !== Kind.OPERATION_DEFINITION) return false;
  }
  let visits = 0, roots = 0, pageNotes = 0;
  function walk(set: SelectionSetNode, depth: number): boolean {
    for (const item of set.selections) {
      if (++visits > 48 || depth > 4) return false;
      if (item.kind === Kind.FIELD) {
        if (depth === 1 && ++roots > 4) return false;
        // A full page can contain 100 notes of 5,000 characters; count aliases too.
        if (depth === 3 && item.name.value === "note" && ++pageNotes > 2) return false;
        if (item.selectionSet && !walk(item.selectionSet, depth + 1)) return false;
      } else {
        const nested = item.kind === Kind.INLINE_FRAGMENT ? item.selectionSet : fragments.get(item.name.value);
        if (!nested || !walk(nested, depth)) return false;
      }
    }
    return true;
  }
  return walk(operations[0].selectionSet, 1);
}

type ById = { id: string };
type Input = { input: unknown };

export function graphqlRoutes(sessions: SessionRepository) {
  const router = Router();
  const companies = companyRepository(), contacts = contactRepository();
  const deals = dealRepository(), activities = activityRepository();
  const rootValue = {
    company: ({ id }: ById, user: string) => getCompany(companies, user, id),
    companies: (args: unknown, user: string) => listCompanies(companies, user, parseCompanyQuery(args)),
    createCompany: ({ input }: Input, user: string) => createCompany(companies, user, parseCompany(input)),
    updateCompany: ({ id, input }: ById & Input, user: string) => changeCompany(companies, user, id, parseCompanyChanges(input)),
    deleteCompany: async ({ id }: ById, user: string) => { await deleteCompany(companies, user, id); return true; },
    contact: ({ id }: ById, user: string) => getContact(contacts, user, id),
    contacts: (args: unknown, user: string) => listContacts(contacts, user, parseContactQuery(args)),
    createContact: ({ input }: Input, user: string) => createContact(contacts, user, parseContact(input)),
    updateContact: ({ id, input }: ById & Input, user: string) => changeContact(contacts, user, id, parseContactChanges(input)),
    deleteContact: async ({ id }: ById, user: string) => { await deleteContact(contacts, user, id); return true; },
    deal: ({ id }: ById, user: string) => getDeal(deals, user, id),
    deals: (args: unknown, user: string) => listDeals(deals, user, parseDealQuery(args)),
    createDeal: ({ input }: Input, user: string) => createDeal(deals, user, parseDeal(input)),
    updateDeal: ({ id, input }: ById & Input, user: string) => changeDeal(deals, user, id, parseDealChanges(input)),
    deleteDeal: async ({ id }: ById, user: string) => { await deleteDeal(deals, user, id); return true; },
    activity: ({ id }: ById, user: string) => getActivity(activities, user, id),
    activities: (args: unknown, user: string) => listActivities(activities, user, parseActivityQuery(args)),
    createActivity: ({ input }: Input, user: string) => createActivity(activities, user, parseActivity(input)),
    updateActivity: ({ id, input }: ById & Input, user: string) => changeActivity(activities, user, id, parseActivityChanges(input)),
    deleteActivity: async ({ id }: ById, user: string) => { await deleteActivity(activities, user, id); return true; },
  };

  // Mount after the same global CSRF and size-limited JSON middleware as REST.
  router.post("/", requireAuth(sessions), async (req, res) => {
    const { query, variables, operationName } = req.body ?? {};
    if (typeof query !== "string" || (operationName != null && typeof operationName !== "string") ||
        (variables != null && (typeof variables !== "object" || Array.isArray(variables)))) {
      res.status(400).json({ errors: [{ message: "Expected a GraphQL request object." }] });
      return;
    }
    let document: DocumentNode;
    try {
      document = parse(query, { maxTokens: 512 });
    } catch {
      res.status(400).json({ errors: [{ message: "Invalid or oversized GraphQL document." }] });
      return;
    }
    if (!withinBudget(document)) {
      res.status(400).json({ errors: [{ message: "Send one operation within the selection limits." }] });
      return;
    }
    const errors = validate(schema, document, [...specifiedRules, NoSchemaIntrospectionCustomRule], { maxErrors: 10 });
    if (errors.length) {
      res.status(400).json({ errors: errors.map(({ message, locations }) => ({ message, locations })) });
      return;
    }
    const result = await execute({ schema, document, rootValue, contextValue: res.locals.user.id, variableValues: variables, operationName });
    if (result.errors && result.data === undefined) {
      res.status(400).json({ errors: [{ message: "Check the operation name and variables." }] });
      return;
    }
    res.json({
      data: result.data,
      errors: result.errors?.map(({ originalError, path }) => ({
        message: originalError instanceof HttpError && originalError.status < 500 ? originalError.message : "Internal server error.",
        path,
      })),
    });
  });
  return router;
}
