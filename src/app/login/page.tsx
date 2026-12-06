"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Image from "next/image";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const loginSchema = z.object({
  email: z.string().email("Ingresa un correo válido"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

type LoginValues = z.infer<typeof loginSchema>;

function formatRetryAfter(seconds: number): string {
  if (seconds < 60) return `${seconds} segundo${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minuto${minutes === 1 ? "" : "s"}`;
}

/**
 * Inicio de sesión (rediseño 2026-12): fondo ciruela de la marca con el logo
 * en blanco y, encima, una tarjeta blanca con los dos campos. El error sale en
 * una franja roja dentro de la tarjeta, justo arriba del botón.
 */
export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") router.replace("/");
  }, [status, router]);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    try {
      await login(values.email, values.password);
      router.push("/");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setFormError("Email o contraseña incorrectos.");
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError(
          error.retryAfter
            ? `Demasiados intentos fallidos. Prueba de nuevo en ${formatRetryAfter(error.retryAfter)}.`
            : "Demasiados intentos fallidos. Prueba de nuevo más tarde."
        );
      } else {
        setFormError(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
      }
    }
  }

  return (
    <div className="flex min-h-svh flex-1 flex-col items-center justify-center gap-5 bg-sidebar px-6 py-10">
      <Image src="/brand/carmessie-mark-white.png" alt="Carmessie Velvet" width={180} height={32} className="h-auto w-44" priority />

      <section className="flex w-full max-w-sm flex-col gap-3 rounded-[18px] bg-card p-5">
        <div>
          <h1 className="text-xl font-black">Panel de administración</h1>
          <p className="text-[13px] text-muted-foreground">Inicia sesión con tu cuenta de equipo.</p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3" noValidate>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className="text-[13px] font-bold">Correo</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="email" placeholder="tu@carmessievelvet.com" className="h-11 rounded-[10px] md:h-11" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <FormLabel className="text-[13px] font-bold">Contraseña</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="current-password" className="h-11 rounded-[10px] md:h-11" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {formError && (
              <p role="alert" className="rounded-[10px] bg-chip-red px-3 py-2.5 text-sm font-bold text-chip-red-fg">
                {formError}
              </p>
            )}

            <Button type="submit" disabled={form.formState.isSubmitting} className="mt-1 h-11 rounded-xl text-sm font-extrabold">
              {form.formState.isSubmitting ? "Ingresando…" : "Ingresar"}
            </Button>
          </form>
        </Form>
      </section>
    </div>
  );
}
