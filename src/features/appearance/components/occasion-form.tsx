"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";

import { Field, FormError } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useActionForm } from "@/hooks/use-action-form";
import { OCCASIONS, type OccasionSetting } from "@/lib/occasions";

import { setOccasionAction } from "../actions";
import { occasionSchema } from "../schemas";

export function OccasionForm({ initial }: { initial: OccasionSetting }) {
  const [mode, setMode] = useState(initial.mode);
  const { form, onSubmit, pending, formError, errorFor } = useActionForm(occasionSchema, setOccasionAction, {
    defaultValues: { mode: initial.mode, message: initial.message ?? "" },
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormError message={formError} />
      <Field id="mode" label="Decorations" hint="Automatic follows the holiday calendar below. Choose an occasion to show it now, or switch decorations off.">
        <NativeSelect
          {...form.register("mode", { onChange: (e) => setMode(e.target.value) })}
        >
          <option value="auto">Automatic (holiday calendar)</option>
          <option value="off">Off — no decorations</option>
          <optgroup label="Show now">
            {OCCASIONS.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
          </optgroup>
        </NativeSelect>
      </Field>
      <Field id="message" label="Extra message (optional)" hint="Shown under the greeting on the home page, e.g. “Our office reopens on 2 January.”" error={errorFor("message")}>
        <Input maxLength={120} disabled={mode === "off"} {...form.register("message")} />
      </Field>
      <Button type="submit" disabled={pending} className="sm:w-fit"><Sparkles aria-hidden /> {pending ? "Saving…" : "Save decorations"}</Button>
    </form>
  );
}
