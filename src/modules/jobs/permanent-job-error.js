export class PermanentJobError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = "PermanentJobError";
    }
}
