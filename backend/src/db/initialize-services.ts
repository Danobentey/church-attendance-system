import type postgres from "postgres";

/** Upgrade legacy name-only configuration without rewriting dated history. */
export async function initializeServices(client: postgres.Sql) {
  await client.begin(async (transaction) => {
    // postgres-js transactions are callable at runtime; its Omit type drops that signature.
    const tx = transaction as unknown as postgres.Sql;
    await tx`select pg_advisory_xact_lock(hashtext('initialize-recurring-services'))`;
    const [config] = await tx`select * from church_config limit 1`;
    if (config?.services_initialized) return;
    const legacy = (config?.recurring_service_names ?? []) as string[];
    const defaults = [
      { name: "Sunday Service", days: [0], category: "church_service" },
      { name: "Youth Class", days: [1], category: "other" },
      { name: "Bible Study", days: [3], category: "other" },
      { name: "Zonal Fellowship", days: [4, 5], category: "other" },
    ];
    // Existing configured names retain their prior daily behavior until an admin edits them.
    const schedules = legacy.length ? legacy.map((name) => ({ name: name.trim(), days: [0,1,2,3,4,5,6], category: "church_service" })) : defaults;
    for (const schedule of schedules) {
      if (!schedule.name) continue;
      await tx`insert into recurring_services (name, category, weekdays, per_zone) values
        (${schedule.name}, ${schedule.category}, ${schedule.days}, ${schedule.name.toLowerCase() === "zonal fellowship"}) on conflict do nothing`;
    }
    // Attach only one existing occurrence per schedule/date. Never delete or merge history.
    await tx`with candidates as (
      select distinct on (r.id, e.date) e.id as event_id, r.id as schedule_id
      from events e join recurring_services r on lower(trim(e.name)) = lower(trim(r.name))
      where e.recurring_service_id is null and e.host_zone_id is null
      and not exists (select 1 from events linked where linked.recurring_service_id = r.id and linked.date = e.date)
      order by r.id, e.date, e.created_at, e.id
    ) update events e set recurring_service_id = c.schedule_id from candidates c where e.id = c.event_id`;
    const [preferred] = config?.default_service_name
      ? await tx`select id from recurring_services where lower(name) = lower(${config.default_service_name}) limit 1`
      : [];
    if (config) {
      await tx`update church_config set services_initialized = true, default_service_id = ${preferred?.id ?? null} where id = ${config.id}`;
    } else {
      await tx`insert into church_config (services_initialized) values (true)`;
    }
  });
}
