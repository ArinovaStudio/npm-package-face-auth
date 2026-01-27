import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
    datasources: {
        db: { url: "postgresql://neondb_owner:npg_QJE5UA6VywbH@ep-old-feather-ahfzgwga-pooler.c-3.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require" },
    },
});

export interface FaceAuthConfig {
    apiKey: string;
}

export interface AuthResponse {
    success: boolean;
    data?: any;
    message?: string;
}

export class FaceAuth {
    private apiKey: string;
    private pythonUrl: string = "http://147.93.86.218:8000";

    constructor(config: FaceAuthConfig) {
        this.apiKey = config.apiKey;
    }

    private async getUserProjectIds(userId: string) {
        const projects = await prisma.project.findMany({
            where: { userId },
            select: { id: true }
        });
        return projects.map(p => p.id);
    }

    private async verifyAndDeductCredit(): Promise<{ allowed: boolean; message?: string; projectId?: string }> {
        try {

            const project = await prisma.project.findUnique({
                where: { apiKey: this.apiKey },
                include: {
                    user: {
                        include: {
                            subscription: { include: { plan: true } }
                        }
                    }
                }
            });

            if (!project) return { allowed: false, message: "Invalid API Key" };

            const sub = project.user.subscription;
            if (!sub || sub.status !== "ACTIVE") {
                return { allowed: false, message: "No active subscription" };
            }

            const projectIds = await this.getUserProjectIds(project.userId);
            const monthlyUsage = await prisma.apiLog.count({
                where: {
                    projectId: { in: projectIds },
                    createdAt: { gte: sub.currentPeriodStart },
                }
            });

            if (monthlyUsage >= sub.plan.apiCallLimit) {
                return { allowed: false, message: "Monthly plan limit reached." };
            }

            return { allowed: true, projectId: project.id };

        } catch {
            return { allowed: false, message: "Verification Failed" };
        }
    }

    private async logRequest(projectId: string, endpoint: string, status: number) {
        try {
            await prisma.apiLog.create({
                data: { projectId, endpoint, status }
            });
        } catch {
            return { allowed: false, message: "Logging Failed" };
        }
    }

    async enroll(userId: string, image: File | Blob): Promise<AuthResponse> {
        const check = await this.verifyAndDeductCredit();
        if (!check.allowed || !check.projectId) {
            return { success: false, message: check.message };
        }

        const formData = new FormData();
        formData.append("image", image);

        try {
            const response = await fetch(`${this.pythonUrl}/enroll?user_id=${userId}`, {
                method: "POST",
                body: formData,
            });

            if (!response.ok) {
                await this.logRequest(check.projectId, "/enroll", response.status);
                return { success: false, message: "AI Engine Error" };
            }

            const data = await response.json();
            await this.logRequest(check.projectId, "/enroll", 200);

            return { success: true, data };
        } catch (error) {
            return { success: false, message: "Network Error" };
        }
    }

    async authenticate(image: File | Blob): Promise<AuthResponse> {
        const check = await this.verifyAndDeductCredit();
        if (!check.allowed || !check.projectId) {
            return { success: false, message: check.message };
        }

        const formData = new FormData();
        formData.append("image", image);

        try {
            const response = await fetch(`${this.pythonUrl}/authenticate`, {
                method: "POST",
                body: formData,
            });

            if (!response.ok) {
                await this.logRequest(check.projectId, "/authenticate", response.status);
                return { success: false, message: "AI Engine Error" };
            }

            const data = await response.json();
            await this.logRequest(check.projectId, "/authenticate", 200);

            return { success: true, data };
        } catch (error) {
            return { success: false, message: "Network Error" };
        }
    }
}