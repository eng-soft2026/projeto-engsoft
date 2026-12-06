"use client";

import { LocateFixed, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../../../components/ui/button.jsx";
import { Checkbox } from "../../../components/ui/checkbox.jsx";
import { Drawer } from "../../../components/ui/drawer.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { BED_TYPE_OPTIONS } from "../../room-types/room-type-labels.js";
import {
    SEARCH_RADIUS_OPTIONS_KM,
    SEARCH_RATING_OPTIONS,
    buildFilterFormValues,
    buildFilteredSearchHref,
    roundCoordinate,
} from "../search-filters.js";

const RATING_OPTIONS = SEARCH_RATING_OPTIONS.map((rating) => ({
    value: String(rating),
    label: `A partir de ${rating}`,
}));

const RADIUS_OPTIONS = SEARCH_RADIUS_OPTIONS_KM.map((radiusKm) => ({
    value: String(radiusKm),
    label: `Até ${radiusKm} km`,
}));

const LOCATION_MESSAGES = Object.freeze({
    set: "Localização definida.",
    loading: "Obtendo sua localização...",
    failed: "Não foi possível obter sua localização.",
    unsupported: "Seu navegador não permite obter a localização.",
});

const GEOLOCATION_OPTIONS = Object.freeze({
    enableHighAccuracy: false,
    timeout: 10000,
    maximumAge: 600000,
});

function readFormValues(form, location) {
    const data = new FormData(form);
    return {
        minPrice: data.get("minPrice") ?? "",
        maxPrice: data.get("maxPrice") ?? "",
        minRating: data.get("minRating") ?? "",
        amenityIds: data.getAll("amenityIds"),
        accessible: data.get("accessible") === "true",
        acceptsPets: data.get("acceptsPets") === "true",
        bedTypes: data.getAll("bedTypes"),
        minArea: data.get("minArea") ?? "",
        maxArea: data.get("maxArea") ?? "",
        radiusKm: data.get("radiusKm") ?? "",
        lat: location.lat,
        lng: location.lng,
    };
}

function hasLocation(location) {
    return location.lat !== "" && location.lng !== "";
}

function CheckboxGroup({ legend, name, options, selectedValues }) {
    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="text-foreground mb-1 text-sm font-medium">
                {legend}
            </legend>
            {options.map((option) => (
                <Checkbox
                    key={option.value}
                    name={name}
                    value={option.value}
                    label={option.label}
                    defaultChecked={selectedValues.includes(option.value)}
                />
            ))}
        </fieldset>
    );
}

function LocationFilter({ location, onLocationChange, defaultRadiusKm }) {
    const [status, setStatus] = useState(hasLocation(location) ? "set" : null);

    function requestLocation() {
        if (!navigator.geolocation) {
            setStatus("unsupported");
            return;
        }
        setStatus("loading");
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                onLocationChange({
                    lat: String(roundCoordinate(coords.latitude)),
                    lng: String(roundCoordinate(coords.longitude)),
                });
                setStatus("set");
            },
            () => setStatus("failed"),
            GEOLOCATION_OPTIONS,
        );
    }

    function clearLocation() {
        onLocationChange({ lat: "", lng: "" });
        setStatus(null);
    }

    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="text-foreground mb-1 text-sm font-medium">
                Distância
            </legend>
            <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={requestLocation}>
                    <LocateFixed aria-hidden="true" className="size-4" />
                    Usar minha localização
                </Button>
                {hasLocation(location) && (
                    <Button variant="ghost" size="sm" onClick={clearLocation}>
                        Remover localização
                    </Button>
                )}
            </div>
            <p role="status" className="text-muted-foreground text-xs">
                {status ? LOCATION_MESSAGES[status] : ""}
            </p>
            <FormField label="Raio de distância">
                <Select
                    name="radiusKm"
                    placeholder="Qualquer distância"
                    options={RADIUS_OPTIONS}
                    defaultValue={defaultRadiusKm}
                    disabled={!hasLocation(location)}
                />
            </FormField>
        </fieldset>
    );
}

export function SearchFiltersForm({ query, amenities = [], onApplied }) {
    const router = useRouter();
    const defaults = buildFilterFormValues(query);
    const [location, setLocation] = useState({
        lat: defaults.lat,
        lng: defaults.lng,
    });
    const hasDates = Boolean(query.checkIn);
    const amenityOptions = amenities.map((amenity) => ({
        value: amenity.id,
        label: amenity.name,
    }));

    function applyFilters(event) {
        event.preventDefault();
        const values = readFormValues(event.currentTarget, location);
        router.push(buildFilteredSearchHref(query, values));
        onApplied?.();
    }

    return (
        <form
            aria-label="Filtros da busca"
            noValidate
            onSubmit={applyFilters}
            className="flex flex-col gap-5"
        >
            <fieldset className="grid grid-cols-2 gap-3">
                <legend className="text-foreground mb-1 text-sm font-medium">
                    Preço total da estadia (R$)
                </legend>
                <FormField label="Preço mínimo">
                    <Input
                        name="minPrice"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        defaultValue={defaults.minPrice}
                        disabled={!hasDates}
                    />
                </FormField>
                <FormField label="Preço máximo">
                    <Input
                        name="maxPrice"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        defaultValue={defaults.maxPrice}
                        disabled={!hasDates}
                    />
                </FormField>
                {!hasDates && (
                    <p className="text-muted-foreground col-span-2 text-xs">
                        Informe as datas da estadia para filtrar por preço.
                    </p>
                )}
            </fieldset>
            <FormField label="Nota mínima">
                <Select
                    name="minRating"
                    placeholder="Qualquer nota"
                    options={RATING_OPTIONS}
                    defaultValue={defaults.minRating}
                />
            </FormField>
            {amenityOptions.length > 0 && (
                <CheckboxGroup
                    legend="Comodidades"
                    name="amenityIds"
                    options={amenityOptions}
                    selectedValues={defaults.amenityIds}
                />
            )}
            <fieldset className="flex flex-col gap-2">
                <legend className="text-foreground mb-1 text-sm font-medium">
                    Características
                </legend>
                <Checkbox
                    name="accessible"
                    value="true"
                    label="Quarto acessível"
                    defaultChecked={defaults.accessible}
                />
                <Checkbox
                    name="acceptsPets"
                    value="true"
                    label="Aceita pets"
                    defaultChecked={defaults.acceptsPets}
                />
            </fieldset>
            <CheckboxGroup
                legend="Tipo de cama"
                name="bedTypes"
                options={BED_TYPE_OPTIONS}
                selectedValues={defaults.bedTypes}
            />
            <fieldset className="grid grid-cols-2 gap-3">
                <legend className="text-foreground mb-1 text-sm font-medium">
                    Área do quarto (m²)
                </legend>
                <FormField label="Área mínima">
                    <Input
                        name="minArea"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        defaultValue={defaults.minArea}
                    />
                </FormField>
                <FormField label="Área máxima">
                    <Input
                        name="maxArea"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        defaultValue={defaults.maxArea}
                    />
                </FormField>
            </fieldset>
            <LocationFilter
                location={location}
                onLocationChange={setLocation}
                defaultRadiusKm={defaults.radiusKm}
            />
            <Button type="submit">Aplicar filtros</Button>
        </form>
    );
}

export function SearchFiltersPanel({ query, amenities = [], activeCount = 0 }) {
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const openLabel = activeCount > 0 ? `Filtros (${activeCount})` : "Filtros";

    return (
        <>
            <div className="lg:hidden">
                <Button
                    variant="secondary"
                    onClick={() => setIsDrawerOpen(true)}
                >
                    <SlidersHorizontal aria-hidden="true" className="size-4" />
                    {openLabel}
                </Button>
                <Drawer
                    isOpen={isDrawerOpen}
                    title="Filtros"
                    onClose={() => setIsDrawerOpen(false)}
                >
                    <SearchFiltersForm
                        query={query}
                        amenities={amenities}
                        onApplied={() => setIsDrawerOpen(false)}
                    />
                </Drawer>
            </div>
            <aside
                aria-labelledby="search-filters-title"
                className="hidden lg:block"
            >
                <h2
                    id="search-filters-title"
                    className="text-foreground mb-4 text-lg font-semibold"
                >
                    Filtros
                </h2>
                <SearchFiltersForm query={query} amenities={amenities} />
            </aside>
        </>
    );
}
