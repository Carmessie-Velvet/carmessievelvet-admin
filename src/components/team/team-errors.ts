import { ApiError } from "@/lib/api-client";

// La API contesta estos errores en inglés; en el panel se muestran en español.
export function staffAccountErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return fallback;
  if (/your own/i.test(err.message)) return "No puedes hacerlo sobre tu propia cuenta.";
  if (/SUPER_ADMIN/.test(err.message)) return "Una cuenta de Super admin no se puede modificar desde aquí.";
  if (/customer account/i.test(err.message)) return "Esta cuenta también es de cliente (tiene pedidos propios): quítale el rol de staff en vez de borrarla.";
  if (/no staff role|Only staff/i.test(err.message)) return "Esta cuenta no tiene un rol de staff.";
  if (/No role change/i.test(err.message)) return "Esa cuenta ya tiene ese rol.";
  return err.message;
}
