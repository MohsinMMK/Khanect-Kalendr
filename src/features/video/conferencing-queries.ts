import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { StaffApiError, staffMutation, staffQuery } from "@/features/clinic/queries/http";
import { personConferencingSchema, type ConferencingChange, type PersonConferencing } from "@/lib/conferencing";

/** One query for the person's default (`/api/staff/conferencing`) or a service's (`…/services/[id]`). Same shape. */
export const conferencingKey = (serviceId?: string) => ["staff", "conferencing", serviceId ?? "mine"] as const;
const pathFor = (serviceId?: string) => (serviceId ? `/api/staff/conferencing/services/${encodeURIComponent(serviceId)}` : "/api/staff/conferencing");

function parse(value: unknown): PersonConferencing {
  const parsed = personConferencingSchema.safeParse(value);
  if (!parsed.success) throw new StaffApiError("The video app setting could not be read.");
  return parsed.data;
}

export function useConferencing(serviceId?: string, enabled = true) {
  return useQuery({
    queryKey: conferencingKey(serviceId),
    queryFn: async ({ signal }) => parse(await staffQuery<unknown>(pathFor(serviceId), signal)),
    enabled,
    // Connecting a calendar on the same page changes which apps work.
    staleTime: 0,
  });
}

export function useSaveConferencing(serviceId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: ConferencingChange) => parse(await staffMutation<unknown>(pathFor(serviceId), "PUT", change)),
    onSuccess: (view) => client.setQueryData(conferencingKey(serviceId), view),
    onError: () => client.invalidateQueries({ queryKey: conferencingKey(serviceId) }),
  });
}
