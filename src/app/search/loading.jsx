import { Spinner } from "../../components/ui/spinner.jsx";

export default function SearchLoading() {
    return (
        <div className="max-w-page px-gutter py-section text-muted-foreground mx-auto flex w-full items-center justify-center gap-2">
            <Spinner label="Carregando resultados" className="size-6" />
            <p>Buscando hospedagens...</p>
        </div>
    );
}
