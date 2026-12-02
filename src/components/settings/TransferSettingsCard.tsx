"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionIcon } from "@/components/ui/section-icon";
import { ApiError } from "@/lib/api-client";
import { settingsService } from "@/services/settings-service";
import type { ApiTransferDetails } from "@/types/settings";

interface RulesForm {
  depositPercent: string;
  balanceGraceDays: string;
  lateFeePerUnit: string; // pesos en pantalla, centavos en la API
  forfeitAfterDays: string;
  depositWindowHours: string;
}

const EMPTY_DETAILS: ApiTransferDetails = { bank: "", accountHolder: "", clabe: "", concept: "" };

/**
 * Reglas de los apartados por transferencia + datos bancarios. Los plazos y el
 * recargo salen de aquí hacia la página pública de la clienta y los correos:
 * no se escriben a mano en ningún frontend.
 */
export function TransferSettingsCard() {
  const [rules, setRules] = useState<RulesForm | null>(null);
  const [details, setDetails] = useState<ApiTransferDetails>(EMPTY_DETAILS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([settingsService.getAppSettings(), settingsService.getTransferDetails()])
      .then(([settings, bank]) => {
        setRules({
          depositPercent: String(settings.depositPercent ?? ""),
          balanceGraceDays: String(settings.balanceGraceDays ?? ""),
          lateFeePerUnit: settings.lateFeePerUnitMinor !== undefined ? String(settings.lateFeePerUnitMinor / 100) : "",
          forfeitAfterDays: String(settings.forfeitAfterDays ?? ""),
          depositWindowHours: String(settings.depositWindowHours ?? ""),
        });
        if (bank) setDetails({ ...EMPTY_DETAILS, ...bank });
      })
      .catch(() => toast.error("No se pudo cargar la configuración de apartados."));
  }, []);

  if (!rules) return null;

  const clabeValid = /^\d{18}$/.test(details.clabe);
  const detailsFilled = details.bank.trim() && details.accountHolder.trim() && details.clabe;

  async function save() {
    if (!rules) return;
    if (detailsFilled && !clabeValid) {
      toast.error("La CLABE debe tener 18 dígitos.");
      return;
    }
    setSaving(true);
    try {
      await settingsService.updateAppSettings({
        depositPercent: Number(rules.depositPercent),
        balanceGraceDays: Number(rules.balanceGraceDays),
        lateFeePerUnitMinor: Math.round(Number(rules.lateFeePerUnit) * 100),
        forfeitAfterDays: Number(rules.forfeitAfterDays),
        depositWindowHours: Number(rules.depositWindowHours),
      });
      if (detailsFilled) {
        await settingsService.updateTransferDetails({
          bank: details.bank.trim(),
          accountHolder: details.accountHolder.trim(),
          clabe: details.clabe,
          concept: details.concept?.trim() || undefined,
        });
      }
      toast.success("Configuración de apartados guardada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  const ruleField = (key: keyof RulesForm, label: string, step = "1") => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input id={key} type="number" min="0" step={step} value={rules[key]} onChange={(e) => setRules({ ...rules, [key]: e.target.value })} />
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <SectionIcon icon={Banknote} index={1} />
          <div>
            <CardTitle>Apartados por transferencia</CardTitle>
            <CardDescription>Reglas y datos bancarios que ve la clienta en su enlace.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {ruleField("depositPercent", "Anticipo (%)")}
          {ruleField("balanceGraceDays", "Días para liquidar sin recargo")}
          {ruleField("lateFeePerUnit", "Recargo diario por pieza (MXN)", "0.01")}
          {ruleField("forfeitAfterDays", "Días para cancelar y quedarse el anticipo")}
          {ruleField("depositWindowHours", "Horas para mandar el anticipo")}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bank">Banco</Label>
            <Input id="bank" value={details.bank} onChange={(e) => setDetails({ ...details, bank: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="holder">Titular</Label>
            <Input id="holder" value={details.accountHolder} onChange={(e) => setDetails({ ...details, accountHolder: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="clabe">CLABE (18 dígitos)</Label>
            <Input id="clabe" inputMode="numeric" maxLength={18} value={details.clabe} aria-invalid={!!details.clabe && !clabeValid} onChange={(e) => setDetails({ ...details, clabe: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="concept">Concepto sugerido (opcional)</Label>
            <Input id="concept" value={details.concept ?? ""} onChange={(e) => setDetails({ ...details, concept: e.target.value })} />
          </div>
        </div>
        <div className="flex justify-end">
          <Button disabled={saving} onClick={() => void save()}>{saving ? "Guardando..." : "Guardar apartados"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}
