pipeline {
    agent any

    environment {
        PATH = "/opt/node-v22.24.0/bin:${env.PATH}"
        IMAGE_NAME = "flipkart-app"
    }

    stages {
        stage('Environment Check') {
            steps {
                sh '''
                    node --version
                    npm --version
                    git --version
                    docker --version
                '''
            }
        }

        stage('Backend Dependencies') {
            steps {
                sh 'npm ci --omit=dev'
            }
        }

        stage('Frontend Dependencies') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Backend Syntax Validation') {
            steps {
                sh '''
                    find backend -name "*.js" -print0 | xargs -0 -n1 node --check
                '''
            }
        }

        stage('Dependency Security Audit') {
            steps {
                sh 'npm audit --omit=dev'
            }
        }

        stage('Frontend Dependency Security Audit') {
            steps {
                dir('frontend') {
                    sh 'npm audit'
                }
            }
        }

        stage('Semgrep Security Scan') {
            steps {
                sh '''
                    docker run --rm \
                        -v "$WORKSPACE:/src" \
                        -w /src \
                        semgrep/semgrep:1.189.0 \
                        semgrep scan \
                        --config p/default \
                        --exclude-rule javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage
                '''
            }
        }

        stage('Frontend Build') {
            steps {
                sh 'GENERATE_SOURCEMAP=false npm run build --prefix frontend'
            }
        }

        stage('Docker Build') {
            steps {
                sh '''
                    docker build -t ${IMAGE_NAME}:ci-${BUILD_NUMBER} .
                '''
            }
        }
        stage('Trivy Image Security Scan') {
            steps {
                sh '''
                    mkdir -p reports

                    /usr/bin/trivy image \
                        --scanners vuln \
                        --format json \
                        --output reports/trivy-image-${BUILD_NUMBER}.json \
                        ${IMAGE_NAME}:ci-${BUILD_NUMBER}

                    /usr/bin/trivy image \
                        --scanners vuln \
                        --severity HIGH,CRITICAL \
                        --ignore-unfixed \
                        --exit-code 1 \
                        ${IMAGE_NAME}:ci-${BUILD_NUMBER}
                '''
            }
            post {
                always {
                    archiveArtifacts artifacts: 'reports/trivy-image-*.json',
                                     allowEmptyArchive: true
                }
            }
        }

    }

    post {
        success {
            echo 'Flipkart CI pipeline completed successfully!'
        }

        failure {
            echo 'Flipkart CI pipeline failed. Check the stage logs.'
        }
    }
}
