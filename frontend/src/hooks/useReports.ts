import {useCallback, useId, useRef, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import type {GenerateInput, ReportServices, Template} from '../types/report';
import {reportServices} from '../services/reportService';

// A12: use the authenticated HTTP services by default.
export default function useReports(services: ReportServices = reportServices) {
    const queryClient = useQueryClient();
    const instanceId = useId();
    const templatesKey = ['reports', instanceId, 'templates'];
    const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
    const selectionVersion = useRef(0);
    const templatesQuery = useQuery({
        queryKey: templatesKey,
        queryFn: () => services.listReportTemplates(),
        retry: false,
    });
    const yearsQuery = useQuery({
        queryKey: ['reports', instanceId, 'years'],
        queryFn: () => services.listReportYears(),
        retry: false,
    });

    const templateMutation = useMutation({
        mutationFn: (id: string) => services.getReportTemplate(id),
    });
    const {mutateAsync: fetchTemplate} = templateMutation;

    // A13: only the latest selection may replace the selected metadata.
    const loadTemplate = useCallback(async (id: string) => {
        const version = ++selectionVersion.current;
        setSelectedTemplate(null);
        const template = await fetchTemplate(id);
        if (template.id !== id) throw new Error('The loaded template does not match the selected version.');
        if (version === selectionVersion.current) setSelectedTemplate(template);
        return template;
    }, [fetchTemplate]);

    // A14: invalidation refetches the active list before upload resolves.
    const uploadMutation = useMutation({
        mutationFn: ({file, name}: {file: File; name: string}) => services.uploadReportTemplate(file, name),
        onSuccess: async () => {
            await queryClient.invalidateQueries({queryKey: templatesKey});
        },
    });
    const {mutateAsync: upload} = uploadMutation;
    const uploadTemplate = useCallback((file: File, name: string) => upload({file, name}), [upload]);

    // A15: return the service payload unchanged; no metrics or download side effects.
    const generationMutation = useMutation({
        mutationFn: (input: GenerateInput) => services.generateReportDocument(input),
    });

    // A17: download the original template without generating a report.
    const downloadMutation = useMutation({
        mutationFn: (id: string) => services.downloadReportTemplate(id),
    });

    return {
        templates: templatesQuery.data ?? [],
        availableYears: yearsQuery.data ?? [],
        isLoadingYears: yearsQuery.isPending,
        yearsError: yearsQuery.error?.message ?? null,
        selectedTemplate,
        isLoading: templatesQuery.isPending,
        isLoadingTemplate: templateMutation.isPending,
        isUploading: uploadMutation.isPending,
        isGenerating: generationMutation.isPending,
        isDownloadingTemplate: downloadMutation.isPending,
        error: templatesQuery.error?.message ?? null,
        templateError: templateMutation.error?.message ?? null,
        uploadError: uploadMutation.error?.message ?? null,
        generationError: generationMutation.error?.message ?? null,
        downloadError: downloadMutation.error?.message ?? null,
        loadTemplate,
        uploadTemplate,
        generateReport: generationMutation.mutateAsync,
        downloadTemplate: downloadMutation.mutateAsync,
    };
}
