export const EMPTY_CART_MESSAGE =
    "Seu carrinho está vazio. Escolha um quarto para reservar.";
export const INVALID_CART_MESSAGE =
    "Não foi possível ler o carrinho. Esvazie-o e escolha os quartos de novo.";
export const UNAVAILABLE_UNIT_MESSAGE =
    "A unidade deste carrinho não está mais disponível para reserva.";
export const UNAVAILABLE_ROOMS_MESSAGE =
    "Alguns quartos do carrinho não estão disponíveis nas datas escolhidas. Remova-os para continuar.";
export const UNKNOWN_ROOM_LABEL = "Quarto indisponível";

export function formatCartRoomLabel(room) {
    if (!room.number) {
        return UNKNOWN_ROOM_LABEL;
    }
    return `Quarto ${room.number} · ${room.roomTypeName}`;
}
