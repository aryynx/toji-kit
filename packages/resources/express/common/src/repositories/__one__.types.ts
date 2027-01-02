export interface __One__Input {
  @each __field____mark__: __ts__;
}

export interface __One__ extends __One__Input {
  id: string;
}

export interface __One__Query {
  limit: number;
  /** The id of the last item on the previous page. */
  after?: string;
  filters: Record<string, string>;
}

/** Every method takes the owner, so one user can never reach another's __many__. */
export interface __One__Store {
  /** Newest first. Returns one more than the limit when there is a next page. */
  list(userId: string, query: __One__Query): Promise<__One__[]>;
  find(userId: string, id: string): Promise<__One__ | null>;
  create(userId: string, input: __One__Input): Promise<__One__>;
  update(userId: string, id: string, changes: Partial<__One__Input>): Promise<__One__ | null>;
  remove(userId: string, id: string): Promise<boolean>;
}
