
pipeline {
    agent any

    environment {
        PATH = "/opt/node-v22.24.0/bin:${env.PATH}"
        IMAGE_NAME = "flipkart-app"
    }

    stages {

        stage('Environment Check') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    mkdir -p reports

                    {
                        node --version
                        npm --version
                        git --version
                        docker --version
                    } 2>&1 | tee -a reports/ci-build.log
                '''
            }
        }

        stage('Backend Dependencies') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    npm ci --omit=dev 2>&1 |
                    tee -a reports/ci-build.log
                '''
            }
        }

        stage('Frontend Dependencies') {
            steps {
                dir('frontend') {
                    sh '''#!/bin/bash
                        set -euo pipefail

                        npm ci 2>&1 |
                        tee -a ../reports/ci-build.log
                    '''
                }
            }
        }

        stage('Backend Syntax Validation') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    find backend -name "*.js" -print0 |
                    xargs -0 -n1 node --check 2>&1 |
                    tee -a reports/ci-build.log
                '''
            }
        }

        stage('Dependency Security Audit') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    npm audit --omit=dev 2>&1 |
                    tee -a reports/ci-build.log
                '''
            }
        }

        stage('Frontend Dependency Security Audit') {
            steps {
                dir('frontend') {
                    sh '''#!/bin/bash
                        set -euo pipefail

                        npm audit 2>&1 |
                        tee -a ../reports/ci-build.log
                    '''
                }
            }
        }

        stage('Semgrep Security Scan') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    docker run --rm \
                        -v "$WORKSPACE:/src" \
                        -w /src \
                        semgrep/semgrep:1.189.0 \
                        semgrep scan \
                        --config p/default \
                        --exclude-rule javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage \
                        2>&1 | tee -a reports/ci-build.log
                '''
            }
        }

        stage('Frontend Build') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    GENERATE_SOURCEMAP=false \
                    npm run build --prefix frontend \
                    2>&1 | tee -a reports/ci-build.log
                '''
            }
        }

        stage('Docker Build') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    docker build \
                        -t ${IMAGE_NAME}:ci-${BUILD_NUMBER} . \
                        2>&1 | tee -a reports/ci-build.log
                '''
            }
        }

        stage('Trivy Image Security Scan') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    mkdir -p reports

                    /usr/bin/trivy image \
                        --scanners vuln \
                        --format json \
                        --output reports/trivy-image-${BUILD_NUMBER}.json \
                        ${IMAGE_NAME}:ci-${BUILD_NUMBER} \
                        2>&1 | tee -a reports/ci-build.log

                    /usr/bin/trivy image \
                        --scanners vuln \
                        --severity HIGH,CRITICAL \
                        --ignore-unfixed \
                        --exit-code 1 \
                        ${IMAGE_NAME}:ci-${BUILD_NUMBER} \
                        2>&1 | tee -a reports/ci-build.log
                '''
            }
        }
    }

    post {

        success {
            echo 'Flipkart CI pipeline completed successfully!'
        }

        failure {
            echo 'Flipkart CI pipeline failed. Starting Gemini AI analysis.'

            script {
                try {
                    withCredentials([
                        string(
                            credentialsId: 'gemini-api-key',
                            variable: 'GEMINI_API_KEY'
                        )
                    ]) {
                        sh '''#!/bin/bash
                            set -eu

                            echo "===== GEMINI AI FAILURE ANALYSIS ====="

                            if [ ! -f scripts/ai_failure_analyzer.py ]; then
                                echo "AI analyzer script not found in Jenkins workspace."
                                exit 1
                            fi

                            if [ ! -f reports/ci-build.log ]; then
                                echo "CI build log not found."
                                exit 1
                            fi

                            python3 -m py_compile \
                                scripts/ai_failure_analyzer.py

                            python3 scripts/ai_failure_analyzer.py \
                                --log reports/ci-build.log \
                                --build "${BUILD_NUMBER}" \
                                --job "${JOB_NAME}"

                            echo "===== AI REPORT GENERATED ====="
                        '''
                    }

                } catch (Exception error) {
                    echo "AI analysis could not complete: ${error}"
                    echo "Preserving the original CI failure status."
                }
            }
        }

        always {
            archiveArtifacts(
                artifacts: 'reports/ci-build.log,reports/ai-analysis.md,reports/trivy-image-*.json',
                allowEmptyArchive: true
            )
        }
    }
}
