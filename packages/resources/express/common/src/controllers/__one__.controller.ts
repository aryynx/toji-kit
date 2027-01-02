// Reads the request, calls a service, sends the reply.
import type { RequestHandler } from "express";
import type { __One__Store } from "../repositories/__one__.types.ts";
import { change__One__, create__One__, delete__One__, get__One__, list__Many__ } from "../services/__one__.service.ts";
import { parse__One__, parse__One__Changes, parse__One__Query } from "../validators/__one__.validator.ts";

export function __camel__Controller(store: __One__Store) {
  const list: RequestHandler = async (req, res) => {
    res.json(await list__Many__(store, res.locals.user.id, parse__One__Query(req.query)));
  };
  const create: RequestHandler = async (req, res) => {
    res.status(201).json({ __one__: await create__One__(store, res.locals.user.id, parse__One__(req.body)) });
  };
  const show: RequestHandler<{ id: string }> = async (req, res) => {
    res.json({ __one__: await get__One__(store, res.locals.user.id, req.params.id) });
  };
  const change: RequestHandler<{ id: string }> = async (req, res) => {
    const changes = parse__One__Changes(req.body);
    res.json({ __one__: await change__One__(store, res.locals.user.id, req.params.id, changes) });
  };
  const remove: RequestHandler<{ id: string }> = async (req, res) => {
    await delete__One__(store, res.locals.user.id, req.params.id);
    res.status(204).end();
  };
  return { list, create, show, change, remove };
}
