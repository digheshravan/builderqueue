"use client";

import { useActionState } from "react";
import { saveAccountLoot } from "./loot-action";

export function LootForm({accountId,values,updated}:{
  accountId:string;
  values:Record<string,number|null>;
  updated:string|null;
}) {
  const [message,action,pending]=useActionState(saveAccountLoot,"");
  return <details className="rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
    <summary className="cursor-pointer font-medium">Loot forecast</summary>
    <p className="my-2 text-sm">{updated ? `Last updated ${updated}` : "Enter your current loot to see forecasts."}</p>
    <form key={JSON.stringify(values)} action={action} className="space-y-3">
      <input type="hidden" name="accountId" value={accountId}/>
      {Object.entries({gold:"Gold",elixir:"Elixir",dark:"Dark elixir"}).map(([key,label]) =>
        <fieldset key={key} className="grid grid-cols-3 gap-2">
          <legend className="text-sm font-medium">{label}</legend>
          {Object.entries({[key]:"Balance",[`${key}_rate`]:"Per day",[`storage_${key}`]:"Capacity"}).map(([name,label]) =>
            <label key={name} className="text-sm">{label}
              <input name={name} defaultValue={values[name] ?? ""} required={!name.startsWith("storage_")}
                placeholder={name.startsWith("storage_")?"Optional":"0"} className="block w-full rounded border px-2 py-1"/>
            </label>)}
        </fieldset>)}
      <button disabled={pending} className="rounded border px-3 py-1">Save loot</button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </form>
  </details>;
}
