package com.shadowtools.features.jobs.service;

import com.shadowtools.features.jobs.mapper.JobMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.JobStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.dto.JobDtos.*;
import com.shadowtools.features.jobs.models.ProcessingJob;
import com.shadowtools.features.jobs.specification.JobSpecification;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.tika.Tika;
import org.springframework.core.io.FileSystemResource;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.core.io.Resource;
import java.util.List;
import java.util.UUID;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;

public interface JobService {

    record Download(Resource resource, String filename, String contentType, long size) {}

    // ───────────────────────── submit ─────────────────────────

    JobResponse submit(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp);

    JobResponse submitPreview(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp);

    // ───────────────────────── read / download ─────────────────────────

    JobResponse status(UUID id, String token);

    Download download(UUID id, String token);

    PaginationResponse<JobResponse> myJobs(JobFilterRequest f);

    // ───────────────────────── cleanup ─────────────────────────

    int cleanupExpired();
}
