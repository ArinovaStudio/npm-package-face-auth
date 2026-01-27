export interface FaceAuthConfig {
    apiKey: string
}

export interface AuthResponse {
    success: boolean,
    data?: any,
    message?: string
}

export class FaceAuth {
    private apiKey: string;
    private baseUrl: string = "http://localhost:3000"; // Change to API url

    constructor (config: FaceAuthConfig){
        this.apiKey = config.apiKey;
    }

    private async request(endpoint: string, formData: FormData): Promise<AuthResponse> {
        try {
            const response = await fetch(`${this.baseUrl}${endpoint}`, {
                method: "POST",
                headers: {
                "x-api-key": this.apiKey,
                },
                body: formData,
            });

            const data = await response.json();
            return data;
        }
        catch (error) {
            return { success: false, message: "Network or Server Error" };
        }
    }

    async enroll(userId: string, image: File | Blob): Promise<AuthResponse> {
        const formData = new FormData();
        formData.append("user_id", userId);
        formData.append("image", image);

        return this.request("/api/face-auth/enroll", formData);
    }

    async authenticate(image: File | Blob): Promise<AuthResponse> {
        const formData = new FormData();
        formData.append("image", image);

        return this.request("/api/face-auth/authenticate", formData);
    }

}