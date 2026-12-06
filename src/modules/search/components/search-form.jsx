"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import {
    SEARCH_FORM_DEFAULT_VALUES,
    searchFormSchema,
} from "../search-form-schema.js";
import { buildSearchFormHref } from "../search-href.js";

export function SearchForm({
    defaultValues = SEARCH_FORM_DEFAULT_VALUES,
    filters,
}) {
    const router = useRouter();
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm({ resolver: zodResolver(searchFormSchema), defaultValues });

    function goToResults(values) {
        router.push(buildSearchFormHref(values, filters));
    }

    return (
        <form
            role="search"
            aria-label="Buscar hotéis"
            noValidate
            onSubmit={handleSubmit(goToResults)}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6"
        >
            <FormField
                label="Destino"
                error={errors.destination?.message}
                className="sm:col-span-2 lg:col-span-6"
            >
                <Input
                    placeholder="Cidade, bairro ou hotel"
                    autoComplete="off"
                    {...register("destination")}
                />
            </FormField>
            <FormField
                label="Check-in"
                error={errors.checkIn?.message}
                className="lg:col-span-2"
            >
                <Input type="date" {...register("checkIn")} />
            </FormField>
            <FormField
                label="Check-out"
                error={errors.checkOut?.message}
                className="lg:col-span-2"
            >
                <Input type="date" {...register("checkOut")} />
            </FormField>
            <FormField label="Adultos" error={errors.adults?.message}>
                <Input type="number" min={1} {...register("adults")} />
            </FormField>
            <FormField label="Crianças" error={errors.children?.message}>
                <Input type="number" min={0} {...register("children")} />
            </FormField>
            <FormField
                label="Quartos"
                error={errors.rooms?.message}
                className="lg:col-span-2"
            >
                <Input type="number" min={1} {...register("rooms")} />
            </FormField>
            <div className="flex items-end sm:col-span-2 lg:col-span-4">
                <Button type="submit" size="lg" className="w-full">
                    <Search aria-hidden="true" className="size-4" />
                    Pesquisar
                </Button>
            </div>
        </form>
    );
}
