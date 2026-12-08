"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { buildHotelReviewsHref, canReviewRoom } from "../review-labels.js";
import { ReviewForm } from "./review-form.jsx";

export function ReviewRoomAction({ room, hotelId, mediaLimits }) {
    const [isOpen, setIsOpen] = useState(false);

    if (room.review) {
        return (
            <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">Avaliada</Badge>
                {hotelId && (
                    <Link
                        href={buildHotelReviewsHref(hotelId)}
                        className="text-primary focus-visible:ring-ring rounded-control text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    >
                        Ver avaliações do hotel
                    </Link>
                )}
            </div>
        );
    }
    if (!canReviewRoom(room)) {
        return null;
    }
    if (!isOpen) {
        return (
            <Button
                variant="secondary"
                size="sm"
                className="w-fit"
                onClick={() => setIsOpen(true)}
            >
                <MessageSquareText aria-hidden="true" className="size-4" />
                Avaliar estadia
            </Button>
        );
    }

    return (
        <ReviewForm
            reservationRoomId={room.id}
            mediaLimits={mediaLimits}
            onCancel={() => setIsOpen(false)}
        />
    );
}
