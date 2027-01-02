import assert from "node:assert/strict";

// Two real cookie sessions and one disposable database, shared by both API transports.
export async function verifyGraphql(call, owner, other) {
  const checks = [];
  const expect = (label, condition) => {
    assert.ok(condition, label);
    checks.push(label);
  };
  const gql = (cookie, query, variables = {}) => call("POST", "/graphql", cookie, { query, variables });
  const contactQuery = "query($id: ID!) { contact(id: $id) { id name company_id phone } }";
  const create = "mutation($company: ID!) { createContact(input:{name:\"Parity\",company_id:$company}) { id name company_id } }";
  const anonymous = await gql("", "{ __typename }");
  expect("GraphQL requires a session", anonymous.status === 401);
  const company = (await call("POST", "/companies", owner, { name: "GraphQL parity" })).data.company;
  assert.ok(company.id, "REST company fixture");
  let id;
  try {
    const reply = await gql(owner, create, { company: company.id });
    const row = reply.data?.data?.createContact;
    expect("GraphQL creates contact linked to REST company", reply.status === 200 && row?.id && row.company_id === company.id);
    id = row.id;
    const fromRest = (await call("GET", `/contacts/${id}`, owner)).data.contact;
    expect("REST sees identical GraphQL record", fromRest.id === id && fromRest.name === row.name && fromRest.company_id === company.id);
    expect("Other account cannot read via REST", (await call("GET", `/contacts/${id}`, other)).status === 404);
    const denied = await gql(other, contactQuery, { id });
    expect("Other account cannot read via GraphQL", denied.data?.errors?.length && !denied.data?.data?.contact);
    const invalidLink = await gql(other, create, { company: company.id });
    expect("GraphQL rejects a foreign company link", invalidLink.data?.errors?.length && !invalidLink.data?.data?.createContact);
    const listing = await gql(owner, "query($company: ID!) { contacts(company_id:$company,limit:2) { contacts { id } next } }", { company: company.id });
    expect("GraphQL lists contacts by company", listing.data?.data?.contacts?.contacts?.[0]?.id === id && listing.data.data.contacts.next === null);
    const bad = await gql(owner, 'mutation { createCompany(input:{name:""}) { id } }');
    expect("GraphQL uses REST field validation", bad.data?.errors?.length && !bad.data?.data?.createCompany);
    const deal = await gql(owner, 'mutation($contact: ID!) { createDeal(input:{title:"Demo",value:10,stage:lead,contact_id:$contact}) { id stage } }', { contact: id });
    expect("GraphQL creates a linked deal", deal.data?.data?.createDeal?.stage === "lead");
    const dealId = deal.data.data.createDeal.id;
    const activity = await gql(owner, 'mutation($deal: ID!) { createActivity(input:{kind:call,note:"Demo",done:false,deal_id:$deal}) { id deal_id } }', { deal: dealId });
    expect("GraphQL creates a linked activity", activity.data?.data?.createActivity?.deal_id === dealId);
    await call("DELETE", `/deals/${dealId}`, owner);
    const activityId = activity.data.data.createActivity.id;
    const afterDelete = await gql(owner, "query($id: ID!) { activity(id:$id) { id deal_id } }", { id: activityId });
    expect("GraphQL sees links cleared by REST deletion", afterDelete.data?.data?.activity?.deal_id === null);
    await call("DELETE", `/activities/${activityId}`, owner);

    await call("PATCH", `/contacts/${id}`, owner, { name: "Updated via REST" });
    const read = await gql(owner, contactQuery, { id });
    expect("GraphQL reads REST edits", read.data?.data?.contact?.name === "Updated via REST");
    const edit = await gql(owner, 'mutation($id: ID!) { updateContact(id:$id,input:{phone:"555-0110"}) { id phone } }', { id });
    expect("GraphQL patches contact", edit.data?.data?.updateContact?.phone === "555-0110");
    expect("REST sees GraphQL edits", (await call("GET", `/contacts/${id}`, owner)).data.contact.phone === "555-0110");
    const removed = await gql(owner, "mutation($id: ID!) { deleteContact(id:$id) }", { id });
    expect("GraphQL deletes contact", removed.data?.data?.deleteContact === true);
    expect("REST sees GraphQL deletion", (await call("GET", `/contacts/${id}`, owner)).status === 404);
    id = undefined;
  } finally {
    if (id) await call("DELETE", `/contacts/${id}`, owner);
    await call("DELETE", `/companies/${company.id}`, owner);
  }
  return checks;
}
